import { BadRequestException } from '@nestjs/common';
import { OrderConditionPhotosService } from './order-condition-photos.service';
import { OrderConditionPhotoCleanupService } from './order-condition-photo-cleanup.service';
import { OtpService } from '../otp/otp.service';

describe('OrderConditionPhotosService & Cleanup & Pickup Proof', () => {
  it('generates checkout upload URLs and attaches >5 customer photos with 7-day expiry', async () => {
    const createSignedUploadUrl = jest.fn().mockResolvedValue({
      data: { signedUrl: 'https://storage.local/upload', token: 'tok-1' },
      error: null,
    });
    const upsertSelect = jest.fn().mockResolvedValue({
      data: [{ id: 'p-1', uploader_role: 'customer' }],
      error: null,
    });
    const upsert = jest.fn(() => ({ select: upsertSelect }));

    const supabase: any = {
      admin: {
        from: jest.fn(() => ({ upsert })),
        storage: {
          from: jest.fn(() => ({ createSignedUploadUrl })),
        },
      },
    };

    const service = new OrderConditionPhotosService(supabase);
    const upload = await service.createCheckoutUploadUrl('prof-1', 'shirt.jpg');
    expect(upload.path).toMatch(/^staging\/prof-1\/.*\.jpg$/);
    expect(upload.signedUrl).toBe('https://storage.local/upload');

    await service.attachCheckoutPhotos('order-1', 'prof-1', [
      { storagePath: upload.path, caption: 'Collar stain' },
    ]);
    expect(upsert).toHaveBeenCalled();
    const insertedRows = (upsert.mock.calls[0] as any[])[0];
    expect(insertedRows[0].uploader_role).toBe('customer');
    expect(insertedRows[0].caption).toBe('Collar stain');
    expect(new Date(insertedRows[0].expires_at).getTime()).toBeGreaterThan(
      Date.now() + 6 * 24 * 60 * 60 * 1000,
    );

    await expect(
      service.attachCheckoutPhotos(
        'order-1',
        'prof-1',
        Array.from({ length: 8 }, (_, i) => ({
          storagePath: `staging/prof-1/00000000-0000-4000-8000-00000000000${i}.jpg`,
        })),
      ),
    ).resolves.toBeDefined();
  });

  it('refuses signed read URLs for expired photos after 7-day retention window', async () => {
    const createSignedUrl = jest.fn().mockResolvedValue({
      data: { signedUrl: 'https://storage.local/read' },
      error: null,
    });
    const rows = [
      {
        id: 'photo-active',
        order_id: 'order-1',
        uploader_role: 'customer',
        storage_path: 'order-1/customer/a.webp',
        expires_at: new Date(Date.now() + 86_400_000).toISOString(),
        deleted_at: null,
      },
      {
        id: 'photo-expired',
        order_id: 'order-1',
        uploader_role: 'driver',
        storage_path: 'order-1/driver/b.webp',
        expires_at: new Date(Date.now() - 10_000).toISOString(),
        deleted_at: null,
      },
    ];

    const query: any = {
      select: jest.fn(() => query),
      eq: jest.fn(() => query),
      order: jest.fn().mockResolvedValue({ data: rows, error: null }),
    };
    const supabase: any = {
      admin: {
        from: jest.fn(() => query),
        storage: { from: jest.fn(() => ({ createSignedUrl })) },
      },
    };

    const service = new OrderConditionPhotosService(supabase);
    const list = await service.listForOrder('order-1');
    expect(list[0].expired).toBe(false);
    expect(list[0].signedUrl).toBe('https://storage.local/read');
    expect(list[1].expired).toBe(true);
    expect(list[1].signedUrl).toBeNull();
    expect(list[1].expiredMessage).toBe(
      'Photo expired after 7-day retention window',
    );
  });

  it('runs hourly cleanup batch using worker lease and removes expired storage files', async () => {
    const remove = jest.fn().mockResolvedValue({ data: [], error: null });
    const updateIn = jest.fn().mockResolvedValue({ error: null });
    const update = jest.fn(() => ({ in: updateIn }));

    const expiredRows = [
      { id: 'exp-1', storage_path: 'order-1/customer/old1.webp' },
      { id: 'exp-2', storage_path: 'order-1/driver/old2.webp' },
    ];
    const selectChain: any = {
      select: jest.fn(() => selectChain),
      lte: jest.fn(() => selectChain),
      is: jest.fn(() => selectChain),
      order: jest.fn(() => selectChain),
      limit: jest.fn().mockResolvedValue({ data: expiredRows, error: null }),
    };

    const rpc = jest.fn(async (name: string, params: any) => {
      if (name === 'acquire_or_renew_worker_lease') {
        return {
          data: [{ holder_id: params.p_holder_id, acquired: true }],
          error: null,
        };
      }
      return { data: null, error: null };
    });

    const supabase: any = {
      admin: {
        from: jest.fn(() => ({ ...selectChain, update })),
        storage: { from: jest.fn(() => ({ remove })) },
        rpc,
      },
    };

    const cleanup = new OrderConditionPhotoCleanupService(supabase);
    const result = await cleanup.runCleanupBatch(100);

    expect(result).toEqual({ acquired: true, deletedCount: 2 });
    expect(remove).toHaveBeenCalledWith([
      'order-1/customer/old1.webp',
      'order-1/driver/old2.webp',
    ]);
    expect(updateIn).toHaveBeenCalledWith('id', ['exp-1', 'exp-2']);
    expect(rpc).toHaveBeenCalledWith(
      'release_worker_lease',
      expect.objectContaining({ p_lease_name: 'order_condition_photo_cleanup' }),
    );
  });

  it('rejects pickup OTP verification when no pickup condition photo is attached', async () => {
    const supabase: any = {
      admin: {
        from: jest.fn((table: string) => {
          const chain: any = {
            select: jest.fn((_cols?: string, opts?: any) => {
              if (opts?.head) {
                return {
                  eq: jest.fn(() => ({
                    eq: jest.fn(() => ({
                      is: jest.fn().mockResolvedValue({ count: 0, error: null }),
                    })),
                  })),
                };
              }
              return chain;
            }),
            eq: jest.fn(() => chain),
            in: jest.fn(() => chain),
            is: jest.fn(() => chain),
            order: jest.fn(() => chain),
            limit: jest.fn(() => chain),
            maybeSingle: jest.fn(async () => {
              if (table === 'orders') {
                return {
                  data: {
                    id: 'order-1',
                    current_status: 'pickup_otp_pending',
                    driver_assignments: [
                      {
                        assignment_type: 'pickup',
                        status: 'arrived',
                        drivers: { profile_id: 'driver-prof-1' },
                      },
                    ],
                  },
                  error: null,
                };
              }
              if (table === 'profile_roles') {
                return { data: [{ roles: { code: 'driver' } }], error: null };
              }
              if (table === 'drivers') {
                return { data: { id: 'drv-1', is_active: true }, error: null };
              }
              if (table === 'driver_assignments') {
                return { data: { id: 'asg-1', assignment_type: 'pickup', status: 'arrived' }, error: null };
              }
              if (table === 'order_otps') {
                const { scryptSync } = require('crypto');
                const salt = 'test-salt';
                const digest = scryptSync('123456', salt, 32).toString('hex');
                return {
                  data: {
                    id: 'otp-1',
                    otp_hash: `${salt}:${digest}`,
                    expires_at: new Date(Date.now() + 60_000).toISOString(),
                    attempt_count: 0,
                    verified_at: null,
                  },
                  error: null,
                };
              }
              return { data: null, error: null };
            }),
            then: (resolve: any) => {
              if (table === 'profile_roles') {
                return Promise.resolve({
                  data: [{ roles: { code: 'driver' } }],
                  error: null,
                }).then(resolve);
              }
              if (table === 'driver_assignments') {
                return Promise.resolve({
                  data: [{ id: 'asg-1', assignment_type: 'pickup', status: 'arrived' }],
                  error: null,
                }).then(resolve);
              }
              return Promise.resolve({ data: [], error: null }).then(resolve);
            },
          };
          return chain;
        }),
        rpc: jest.fn(),
      },
    };

    const otpService = new OtpService(supabase);
    await expect(
      otpService.verify('driver-prof-1', 'order-1', 'pickup', '123456'),
    ).rejects.toThrow(
      'At least one pickup condition photo is required before completing pickup.',
    );
  });

  it('rejects path traversal and malformed storage_path values', async () => {
    const supabase: any = { admin: { from: jest.fn(), storage: { from: jest.fn() } } };
    const service = new OrderConditionPhotosService(supabase);

    await expect(
      service.attachCheckoutPhotos('order-1', 'prof-1', [
        { storagePath: 'staging/prof-1/../other.jpg' },
      ]),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.attachCheckoutPhotos('order-1', 'prof-1', [
        { storagePath: 'staging/prof-1/../../secret.jpg' },
      ]),
    ).rejects.toThrow(BadRequestException);

    await expect(
      service.attachCheckoutPhotos('order-1', 'prof-1', [
        { storagePath: 'staging/prof-1/photo.jpg?token=123' },
      ]),
    ).rejects.toThrow(BadRequestException);
  });
});
