import {Platform} from 'react-native';
import {GoogleSignin} from '@react-native-google-signin/google-signin';
import {signInWithGoogle} from './googleAuth';
import * as authApi from './authApi';
import * as env from '../config/environment';

jest.mock('./authApi', () => ({
  signInWithGoogleIdToken: jest.fn(),
}));

describe('googleAuth', () => {
  const originalOs = Platform.OS;
  const originalWindow = (globalThis as any).window;
  const originalCrypto = (globalThis as any).crypto;

  beforeEach(() => {
    jest.clearAllMocks();
    Object.defineProperty(env, 'GOOGLE_WEB_CLIENT_ID', {
      value: 'test-web-client-id.apps.googleusercontent.com',
      configurable: true,
    });
    (globalThis as any).crypto = {
      getRandomValues: jest.fn((arr: Uint8Array) => {
        arr.fill(0xab);
        return arr;
      }),
      subtle: {
        digest: jest.fn().mockResolvedValue(new Uint8Array([0x01, 0x23, 0x45, 0x67]).buffer),
      },
    };
  });

  afterEach(() => {
    Object.defineProperty(Platform, 'OS', {
      value: originalOs,
      configurable: true,
    });
    (globalThis as any).window = originalWindow;
    (globalThis as any).crypto = originalCrypto;
  });

  it('throws a clear error when BW_GOOGLE_WEB_CLIENT_ID is missing', async () => {
    Object.defineProperty(env, 'GOOGLE_WEB_CLIENT_ID', {
      value: '',
      configurable: true,
    });

    await expect(signInWithGoogle()).rejects.toThrow(
      'BW_GOOGLE_WEB_CLIENT_ID',
    );
  });

  it('throws a clear error when BW_GOOGLE_WEB_CLIENT_ID matches the Android client ID', async () => {
    Object.defineProperty(env, 'GOOGLE_WEB_CLIENT_ID', {
      value: env.GOOGLE_ANDROID_CLIENT_ID,
      configurable: true,
    });

    await expect(signInWithGoogle()).rejects.toThrow(
      'BW_GOOGLE_WEB_CLIENT_ID must be your Web OAuth Client ID',
    );
  });

  it('uses Google Identity Services on web and exchanges the credential with backend', async () => {
    Object.defineProperty(Platform, 'OS', {
      value: 'web',
      configurable: true,
    });
    Object.defineProperty(env, 'GOOGLE_WEB_CLIENT_ID', {
      value: 'web-client-1.apps.googleusercontent.com',
      configurable: true,
    });

    let capturedInitializeOpts: any;
    (globalThis as any).window = {
      google: {
        accounts: {
          id: {
            initialize: jest.fn((opts: any) => {
              capturedInitializeOpts = opts;
            }),
            prompt: jest.fn(() => {
              capturedInitializeOpts?.callback?.({credential: 'web-google-id-token'});
            }),
          },
        },
      },
    };

    const mockSession = {
      session: {access_token: 'access-1', refresh_token: 'refresh-1'},
      user: {id: 'u-1', email: 'user@example.com', phone: null},
      profile: {id: 'u-1', is_active: true},
    };
    (authApi.signInWithGoogleIdToken as jest.Mock).mockResolvedValue(mockSession);

    const result = await signInWithGoogle();
    const expectedRawNonce = 'ab'.repeat(32);
    const expectedHashedNonce = '01234567';
    expect(capturedInitializeOpts.nonce).toBe(expectedHashedNonce);
    expect(authApi.signInWithGoogleIdToken).toHaveBeenCalledWith(
      'web-google-id-token',
      expectedRawNonce,
    );
    expect(result).toEqual(mockSession);
  });

  it('returns null when web Google prompt is dismissed without credential', async () => {
    Object.defineProperty(Platform, 'OS', {
      value: 'web',
      configurable: true,
    });

    (globalThis as any).window = {
      google: {
        accounts: {
          id: {
            initialize: jest.fn(),
            prompt: jest.fn((listener: any) => {
              listener({
                isDismissedMoment: () => true,
                getDismissedReason: () => 'tap_outside',
              });
            }),
          },
        },
      },
    };

    const result = await signInWithGoogle();
    expect(result).toBeNull();
    expect(authApi.signInWithGoogleIdToken).not.toHaveBeenCalled();
  });

  it('uses native GoogleSignin on Android and exchanges idToken with backend', async () => {
    Object.defineProperty(Platform, 'OS', {
      value: 'android',
      configurable: true,
    });

    (GoogleSignin.signIn as jest.Mock).mockResolvedValue({
      type: 'success',
      data: {idToken: 'android-google-id-token'},
    });

    const mockSession = {
      session: {access_token: 'access-2', refresh_token: 'refresh-2'},
      user: {id: 'u-2', email: 'android@example.com', phone: null},
      profile: {id: 'u-2', is_active: true},
    };
    (authApi.signInWithGoogleIdToken as jest.Mock).mockResolvedValue(mockSession);

    const result = await signInWithGoogle();
    expect(GoogleSignin.configure).toHaveBeenCalledWith({
      webClientId: 'test-web-client-id.apps.googleusercontent.com',
      offlineAccess: false,
      scopes: ['email', 'profile'],
    });
    expect(GoogleSignin.hasPlayServices).toHaveBeenCalled();
    expect(authApi.signInWithGoogleIdToken).toHaveBeenCalledWith('android-google-id-token', undefined);
    expect(result).toEqual(mockSession);
  });

  it('rejects non-customer roles returned by Google Sign-In and signs out', async () => {
    Object.defineProperty(Platform, 'OS', {
      value: 'android',
      configurable: true,
    });

    (GoogleSignin.signIn as jest.Mock).mockResolvedValue({
      type: 'success',
      data: {idToken: 'driver-google-id-token'},
    });
    (authApi.signInWithGoogleIdToken as jest.Mock).mockResolvedValue({
      session: {access_token: 'access-3', refresh_token: 'refresh-3'},
      user: {id: 'u-3', email: 'driver@example.com', phone: null},
      profile: {id: 'u-3', is_active: true, accountRole: 'driver'},
    });

    await expect(signInWithGoogle()).rejects.toThrow(
      'Google Sign-In is only available for customer accounts.',
    );
    expect(GoogleSignin.signOut).toHaveBeenCalled();
  });

  it('surfaces a clear message when backend returns 404 for /auth/google', async () => {
    Object.defineProperty(Platform, 'OS', {
      value: 'android',
      configurable: true,
    });

    (GoogleSignin.signIn as jest.Mock).mockResolvedValue({
      type: 'success',
      data: {idToken: 'android-google-id-token'},
    });
    (authApi.signInWithGoogleIdToken as jest.Mock).mockRejectedValue({
      status: 404,
      message: 'Driver operation is not available.',
    });

    await expect(signInWithGoogle()).rejects.toThrow(
      'Google Sign-In is not available on this server yet (404). Please deploy the latest backend.',
    );
  });
});
