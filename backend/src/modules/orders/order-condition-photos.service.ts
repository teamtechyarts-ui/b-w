import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { SupabaseService } from '../supabase/supabase.service';

export const ORDER_CONDITION_PHOTOS_BUCKET = 'order-condition-photos';
export const MAX_ORDER_CONDITION_PHOTOS_PER_ROLE = 5;
export const CONDITION_PHOTO_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
export const EXPIRED_CONDITION_PHOTO_MESSAGE =
  'Photo expired after 7-day retention window';

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp']);
const SAFE_STORAGE_PATH_REGEX =
  /^(staging\/[a-z0-9_-]+|[a-z0-9_-]+\/(customer|driver))\/[a-z0-9_-]+\.(jpg|jpeg|png|webp)$/i;

export interface OrderConditionPhotoWithUrl {
  id: string;
  order_id: string;
  order_item_id: string | null;
  uploaded_by: string | null;
  uploader_role: 'customer' | 'driver';
  storage_path: string;
  caption: string | null;
  expires_at: string;
  deleted_at: string | null;
  created_at: string;
  signedUrl: string | null;
  expired: boolean;
  expiredMessage: string | null;
}

@Injectable()
export class OrderConditionPhotosService {
  private readonly logger = new Logger(OrderConditionPhotosService.name);

  constructor(private readonly s: SupabaseService) {}

  private extractValidExtension(fileName: string): string {
    const clean = (fileName || '').trim().toLowerCase();
    const match = clean.match(/\.([a-z0-9]+)$/);
    const ext = match?.[1] ?? '';
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      throw new BadRequestException(
        'Only JPEG, PNG, and WebP images are supported.',
      );
    }
    return ext;
  }

  private validateSafeStoragePath(
    storagePath: string,
    allowedPrefixes: string[],
  ): string {
    const cleanPath = (storagePath || '').trim();
    if (
      !cleanPath ||
      cleanPath.includes('..') ||
      cleanPath.includes('\\') ||
      cleanPath.startsWith('/') ||
      /[\s?#]/.test(cleanPath) ||
      !SAFE_STORAGE_PATH_REGEX.test(cleanPath) ||
      !allowedPrefixes.some(prefix => cleanPath.startsWith(prefix))
    ) {
      throw new BadRequestException('Invalid garment photo storage path.');
    }
    return cleanPath;
  }

  private async resolveOrderRole(
    profileId: string,
    orderId: string,
  ): Promise<{
    isCustomer: boolean;
    isPickupDriver: boolean;
    isAnyAssignedDriver: boolean;
    isStaffOrAdmin: boolean;
  }> {
    const db = this.s.admin;

    const [{ data: order }, { data: roles }] = await Promise.all([
      db
        .from('orders')
        .select('id, current_status, customers(profile_id)')
        .eq('id', orderId)
        .maybeSingle(),
      db
        .from('profile_roles')
        .select('roles(code)')
        .eq('profile_id', profileId),
    ]);

    if (!order) {
      throw new NotFoundException('Order not found');
    }

    const roleCodes = (roles ?? [])
      .map((r: any) => r.roles?.code)
      .filter(Boolean);
    const isStaffOrAdmin = roleCodes.some((c: string) =>
      ['admin', 'manager', 'facility_employee'].includes(c),
    );
    const isCustomer = (order as any).customers?.profile_id === profileId;

    const { data: driver } = await db
      .from('drivers')
      .select('id')
      .eq('profile_id', profileId)
      .eq('is_active', true)
      .maybeSingle();

    let isPickupDriver = false;
    let isAnyAssignedDriver = false;

    if (driver?.id) {
      const { data: assignments } = await db
        .from('driver_assignments')
        .select('assignment_type, status')
        .eq('order_id', orderId)
        .eq('driver_id', driver.id)
        .in('status', ['assigned', 'accepted', 'en_route', 'arrived', 'completed']);

      isAnyAssignedDriver = (assignments ?? []).length > 0;
      isPickupDriver = (assignments ?? []).some(
        (a: any) =>
          a.assignment_type === 'pickup' &&
          ['assigned', 'accepted', 'en_route', 'arrived'].includes(a.status),
      );
    }

    return {
      isCustomer,
      isPickupDriver,
      isAnyAssignedDriver,
      isStaffOrAdmin,
    };
  }

  async createCheckoutUploadUrl(profileId: string, fileName: string) {
    const ext = this.extractValidExtension(fileName);
    const path = `staging/${profileId}/${randomUUID()}.${ext}`;
    const { data, error } = await this.s.admin.storage
      .from(ORDER_CONDITION_PHOTOS_BUCKET)
      .createSignedUploadUrl(path);

    if (error || !data?.signedUrl) {
      throw new BadRequestException(
        error?.message || 'Unable to prepare garment photo upload URL.',
      );
    }

    return {
      path,
      signedUrl: data.signedUrl,
      token: data.token,
    };
  }

  async createOrderUploadUrl(
    profileId: string,
    orderId: string,
    fileName: string,
    requestedRole?: 'customer' | 'driver',
  ) {
    const ext = this.extractValidExtension(fileName);
    const access = await this.resolveOrderRole(profileId, orderId);

    let role: 'customer' | 'driver';
    if (requestedRole === 'driver') {
      if (!access.isPickupDriver) {
        throw new ForbiddenException(
          'Only the assigned pickup driver can upload pickup condition photos.',
        );
      }
      role = 'driver';
    } else if (requestedRole === 'customer') {
      if (!access.isCustomer) {
        throw new ForbiddenException(
          'Only the order customer can upload customer garment photos.',
        );
      }
      role = 'customer';
    } else if (access.isPickupDriver) {
      role = 'driver';
    } else if (access.isCustomer) {
      role = 'customer';
    } else {
      throw new ForbiddenException(
        'You do not have permission to upload condition photos for this order.',
      );
    }

    const { count } = await this.s.admin
      .from('order_condition_photos')
      .select('id', { count: 'exact', head: true })
      .eq('order_id', orderId)
      .eq('uploader_role', role)
      .is('deleted_at', null);

    if ((count ?? 0) >= MAX_ORDER_CONDITION_PHOTOS_PER_ROLE) {
      throw new BadRequestException(
        `You can upload up to ${MAX_ORDER_CONDITION_PHOTOS_PER_ROLE} garment photos per order.`,
      );
    }

    const path = `${orderId}/${role}/${randomUUID()}.${ext}`;
    const { data, error } = await this.s.admin.storage
      .from(ORDER_CONDITION_PHOTOS_BUCKET)
      .createSignedUploadUrl(path);

    if (error || !data?.signedUrl) {
      throw new BadRequestException(
        error?.message || 'Unable to prepare condition photo upload URL.',
      );
    }

    return {
      path,
      signedUrl: data.signedUrl,
      token: data.token,
      uploaderRole: role,
    };
  }

  async attachCheckoutPhotos(
    orderId: string,
    profileId: string,
    photos: Array<{ storagePath: string; caption?: string; orderItemId?: string }>,
  ) {
    if (!photos?.length) {
      return [];
    }
    if (photos.length > MAX_ORDER_CONDITION_PHOTOS_PER_ROLE) {
      throw new BadRequestException(
        `At most ${MAX_ORDER_CONDITION_PHOTOS_PER_ROLE} customer garment photos are allowed per order.`,
      );
    }

    const expiresAt = new Date(
      Date.now() + CONDITION_PHOTO_RETENTION_MS,
    ).toISOString();

    const rows = photos.map(photo => {
      const cleanPath = this.validateSafeStoragePath(photo.storagePath, [
        `staging/${profileId}/`,
        `${orderId}/customer/`,
      ]);
      return {
        order_id: orderId,
        order_item_id: photo.orderItemId ?? null,
        uploaded_by: profileId,
        uploader_role: 'customer' as const,
        storage_path: cleanPath,
        caption: photo.caption?.trim() || null,
        expires_at: expiresAt,
      };
    });

    const { data, error } = await this.s.admin
      .from('order_condition_photos')
      .upsert(rows, { onConflict: 'storage_path', ignoreDuplicates: true })
      .select('*');

    if (error) {
      this.logger.warn(
        `Failed to attach checkout condition photos for order ${orderId}: ${error.message}`,
      );
      throw new BadRequestException(
        error.message || 'Unable to attach garment photos to order.',
      );
    }

    return data ?? [];
  }

  async attachOrderPhoto(
    profileId: string,
    orderId: string,
    storagePath: string,
    caption?: string,
    orderItemId?: string,
  ) {
    const access = await this.resolveOrderRole(profileId, orderId);
    const cleanPath = this.validateSafeStoragePath(storagePath, [
      `${orderId}/driver/`,
      `${orderId}/customer/`,
      `staging/${profileId}/`,
    ]);
    const isDriverPath = cleanPath.startsWith(`${orderId}/driver/`);
    const isCustomerPath =
      cleanPath.startsWith(`${orderId}/customer/`) ||
      cleanPath.startsWith(`staging/${profileId}/`);

    let role: 'customer' | 'driver';
    if (isDriverPath) {
      if (!access.isPickupDriver) {
        throw new ForbiddenException(
          'Only the assigned pickup driver can attach pickup condition photos.',
        );
      }
      role = 'driver';
    } else if (isCustomerPath) {
      if (!access.isCustomer) {
        throw new ForbiddenException(
          'Only the order customer can attach customer garment photos.',
        );
      }
      role = 'customer';
    } else {
      throw new BadRequestException('Invalid condition photo storage path.');
    }

    const { count } = await this.s.admin
      .from('order_condition_photos')
      .select('id', { count: 'exact', head: true })
      .eq('order_id', orderId)
      .eq('uploader_role', role)
      .is('deleted_at', null);

    if ((count ?? 0) >= MAX_ORDER_CONDITION_PHOTOS_PER_ROLE) {
      throw new BadRequestException(
        `At most ${MAX_ORDER_CONDITION_PHOTOS_PER_ROLE} ${role} photos are allowed per order.`,
      );
    }

    const expiresAt = new Date(
      Date.now() + CONDITION_PHOTO_RETENTION_MS,
    ).toISOString();

    const { data, error } = await this.s.admin
      .from('order_condition_photos')
      .upsert(
        {
          order_id: orderId,
          order_item_id: orderItemId ?? null,
          uploaded_by: profileId,
          uploader_role: role,
          storage_path: cleanPath,
          caption: caption?.trim() || null,
          expires_at: expiresAt,
        },
        { onConflict: 'storage_path', ignoreDuplicates: true },
      )
      .select('*')
      .single();

    if (error) {
      throw new BadRequestException(error.message);
    }

    return data;
  }

  async listForOrder(orderId: string): Promise<OrderConditionPhotoWithUrl[]> {
    const db = this.s.admin;
    if (!db?.from) {
      return [];
    }

    try {
      const { data: rows, error } = await db
        .from('order_condition_photos')
        .select('*')
        .eq('order_id', orderId)
        .order('created_at', { ascending: true });

      if (error || !Array.isArray(rows) || rows.length === 0) {
        return [];
      }

      const nowMs = Date.now();
      return Promise.all(
        rows.map(async (row: any) => {
          const isExpired =
            Boolean(row.deleted_at) ||
            (row.expires_at ? new Date(row.expires_at).getTime() <= nowMs : false);

          if (isExpired || !db.storage?.from) {
            return {
              ...row,
              signedUrl: null,
              expired: isExpired,
              expiredMessage: isExpired ? EXPIRED_CONDITION_PHOTO_MESSAGE : null,
            };
          }

          const { data: signed, error: signErr } = await db.storage
            .from(ORDER_CONDITION_PHOTOS_BUCKET)
            .createSignedUrl(row.storage_path, 3600);

          if (signErr || !signed?.signedUrl) {
            return {
              ...row,
              signedUrl: null,
              expired: false,
              expiredMessage: null,
            };
          }

          return {
            ...row,
            signedUrl: signed.signedUrl,
            expired: false,
            expiredMessage: null,
          };
        }),
      );
    } catch {
      return [];
    }
  }

  async getSignedPhotoUrlForRequester(
    profileId: string,
    orderId: string,
    photoId: string,
  ) {
    const access = await this.resolveOrderRole(profileId, orderId);
    if (
      !access.isCustomer &&
      !access.isAnyAssignedDriver &&
      !access.isStaffOrAdmin
    ) {
      throw new ForbiddenException(
        'You do not have permission to view photos for this order.',
      );
    }

    const { data: row, error } = await this.s.admin
      .from('order_condition_photos')
      .select('*')
      .eq('id', photoId)
      .eq('order_id', orderId)
      .maybeSingle();

    if (error || !row) {
      throw new NotFoundException('Condition photo not found.');
    }

    const isExpired =
      Boolean(row.deleted_at) ||
      (row.expires_at ? new Date(row.expires_at).getTime() <= Date.now() : false);

    if (isExpired) {
      return {
        id: row.id,
        signedUrl: null,
        expired: true,
        expiredMessage: EXPIRED_CONDITION_PHOTO_MESSAGE,
      };
    }

    const { data: signed, error: signErr } = await this.s.admin.storage
      .from(ORDER_CONDITION_PHOTOS_BUCKET)
      .createSignedUrl(row.storage_path, 3600);

    if (signErr || !signed?.signedUrl) {
      throw new BadRequestException('Unable to generate photo view URL.');
    }

    return {
      id: row.id,
      signedUrl: signed.signedUrl,
      expired: false,
      expiredMessage: null,
    };
  }
}
