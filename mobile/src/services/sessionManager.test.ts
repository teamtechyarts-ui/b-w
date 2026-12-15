import {
  clearSession,
  ensureFreshSession,
  getStoredSession,
  hydrateSession,
  persistSession,
  refreshStoredSession,
} from './sessionManager';
import {
  clearSecureSession,
  loadSecureSession,
  saveSecureSession,
} from './secureSessionStorage';
import { apiRequest } from './api';

jest.mock('./secureSessionStorage', () => ({
  clearSecureSession: jest.fn(),
  loadSecureSession: jest.fn(),
  saveSecureSession: jest.fn(),
}));

describe('sessionManager & persistent auth lifecycle', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await clearSession();
    jest.clearAllMocks();
    globalThis.fetch = jest.fn() as any;
  });

  afterAll(() => {
    globalThis.fetch = originalFetch;
  });

  test('logout clears in-memory and secure persisted session', async () => {
    await persistSession({
      session: { access_token: 'access', refresh_token: 'refresh' },
      user: { id: 'user', phone: '+919999999999' },
    });
    expect(getStoredSession()?.accessToken).toBe('access');
    await clearSession();
    expect(getStoredSession()).toBeNull();
    expect(saveSecureSession).toHaveBeenCalled();
    expect(clearSecureSession).toHaveBeenCalled();
  });

  test('cold-boot hydrateSession restores persisted session and retains it when offline', async () => {
    const expiredStored = {
      version: 1 as const,
      accessToken: 'stored-access',
      refreshToken: 'stored-refresh',
      expiresAt: Date.now() - 10_000,
      phone: null,
      userId: 'cust-1',
      profile: { id: 'cust-1', accountRole: 'customer', is_active: true },
    };
    (loadSecureSession as jest.Mock).mockResolvedValueOnce(expiredStored);
    (globalThis.fetch as jest.Mock).mockRejectedValueOnce(new Error('Network request failed'));

    const restored = await hydrateSession();
    expect(restored?.accessToken).toBe('stored-access');
    expect(restored?.profile).toEqual(expiredStored.profile);
    expect(clearSecureSession).not.toHaveBeenCalled();
  });

  test('refreshStoredSession preserves session on 500 or non-auth 400 and clears on 401/403/invalid_grant', async () => {
    await persistSession({
      session: { access_token: 'a1', refresh_token: 'r1', expires_in: 3600 },
      user: { id: 'u1' },
      profile: { id: 'u1', accountRole: 'driver' },
    });

    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 500,
      text: async () => 'Internal server error',
    });
    await expect(refreshStoredSession()).rejects.toThrow('temporarily unavailable');
    expect(getStoredSession()?.accessToken).toBe('a1');

    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ message: 'Database timeout' }),
    });
    await expect(refreshStoredSession()).rejects.toThrow('temporarily unavailable');
    expect(getStoredSession()?.accessToken).toBe('a1');

    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: false,
      status: 400,
      text: async () => JSON.stringify({ error: 'invalid_grant' }),
    });
    await expect(refreshStoredSession()).rejects.toThrow('session has expired');
    expect(getStoredSession()).toBeNull();
  });

  test('ensureFreshSession refreshes expiring token and survives offline error', async () => {
    await persistSession({
      session: { access_token: 'old-access', refresh_token: 'old-refresh', expires_in: 10 },
      user: { id: 'u2' },
      profile: { id: 'u2', accountRole: 'admin' },
    });

    (globalThis.fetch as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    const offlineToken = await ensureFreshSession();
    expect(offlineToken).toBe('old-access');
    expect(getStoredSession()?.accessToken).toBe('old-access');

    (globalThis.fetch as jest.Mock).mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        session: {
          access_token: 'fresh-access',
          refresh_token: 'fresh-refresh',
          expires_in: 3600,
        },
        user: { id: 'u2' },
        profile: { id: 'u2', accountRole: 'admin' },
      }),
    });

    const refreshed = await ensureFreshSession();
    expect(refreshed).toBe('fresh-access');
    expect(getStoredSession()?.refreshToken).toBe('fresh-refresh');
  });

  test('apiRequest performs single-flight 401 token refresh and replays failed requests', async () => {
    await persistSession({
      session: { access_token: 'expired-access', refresh_token: 'refresh-1', expires_in: 3600 },
      user: { id: 'u3' },
      profile: { id: 'u3', accountRole: 'facility_employee' },
    });

    let refreshCount = 0;
    (globalThis.fetch as jest.Mock).mockImplementation(async (url: string, init: any) => {
      if (url.endsWith('/auth/refresh')) {
        refreshCount += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            session: {
              access_token: 'rotated-access',
              refresh_token: 'rotated-refresh',
              expires_in: 3600,
            },
            user: { id: 'u3' },
            profile: { id: 'u3', accountRole: 'facility_employee' },
          }),
        };
      }

      const authHeader = init?.headers?.Authorization;
      if (authHeader === 'Bearer expired-access') {
        return {
          ok: false,
          status: 401,
          headers: { get: () => 'application/json' },
          json: async () => ({ message: 'Unauthorized' }),
        };
      }

      return {
        ok: true,
        status: 200,
        headers: { get: () => 'application/json' },
        json: async () => ({ ok: true, path: url }),
      };
    });

    const [res1, res2] = await Promise.all([
      apiRequest<{ ok: boolean }>('/facility/me/dashboard', { accessToken: 'expired-access' }),
      apiRequest<{ ok: boolean }>('/auth/me', { accessToken: 'expired-access' }),
    ]);

    expect(res1.ok).toBe(true);
    expect(res2.ok).toBe(true);
    expect(refreshCount).toBe(1);
    expect(getStoredSession()?.accessToken).toBe('rotated-access');
  });
});
