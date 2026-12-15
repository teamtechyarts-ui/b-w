import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { SupabaseService } from '../supabase/supabase.service';
import { CreateCustomerClaimDto } from './dto/claim.dto';

@Injectable()
export class ClaimsService {
  constructor(private readonly supabase: SupabaseService) {}

  private db() {
    return this.supabase.admin;
  }

  private throwDatabaseError(
    error: { code?: string; message?: string },
    fallback: string,
  ): never {
    if (error.code === 'P0002') {
      throw new NotFoundException(error.message ?? fallback);
    }

    if (error.code === '42501') {
      throw new ForbiddenException(error.message ?? fallback);
    }

    if (['23505', '23514', '40001'].includes(error.code ?? '')) {
      throw new ConflictException(error.message ?? fallback);
    }

    throw new BadRequestException(error.message ?? fallback);
  }

  private async customerId(profileId: string) {
    const { data, error } = await this.db()
      .from('customers')
      .select('id')
      .eq('profile_id', profileId)
      .maybeSingle();

    if (error || !data) {
      throw new NotFoundException('Customer profile not found');
    }

    return data.id;
  }

  private async requireOwnedOrder(profileId: string, orderId: string) {
    const customerId = await this.customerId(profileId);
    const { data, error } = await this.db()
      .from('orders')
      .select('id')
      .eq('id', orderId)
      .eq('customer_id', customerId)
      .maybeSingle();

    if (error || !data) {
      throw new NotFoundException('Order not found');
    }

    return customerId;
  }

  private isMissingOnConflictConstraint(error: { code?: string; message?: string } | null | undefined): boolean {
    if (!error) return false;
    return (
      error.code === '42P10' ||
      String(error.message ?? '')
        .toLowerCase()
        .includes('no unique or exclusion constraint matching the on conflict specification')
    );
  }

  private async createClaimFallback(
    profileId: string,
    orderId: string,
    dto: CreateCustomerClaimDto,
  ) {
    const customerId = await this.customerId(profileId);
    const { data: order, error: orderError } = await this.db()
      .from('orders')
      .select('id,customer_id,current_status,claim_deadline_at')
      .eq('id', orderId)
      .eq('customer_id', customerId)
      .maybeSingle();

    if (orderError || !order) {
      throw new NotFoundException('Order not found');
    }

    if (
      !['delivered', 'claim_period_active', 'completed'].includes(
        order.current_status,
      )
    ) {
      throw new ConflictException(
        `Claims are only available after delivery (order is ${order.current_status})`,
      );
    }

    if (
      order.claim_deadline_at &&
      new Date(order.claim_deadline_at).getTime() <= Date.now()
    ) {
      throw new ConflictException(
        'The 24-hour claim window for this order has expired.',
      );
    }

    const cleanDescription = dto.description.trim();
    const { data: existingClaim } = await this.db()
      .from('customer_order_claims')
      .select('*')
      .eq('customer_id', customerId)
      .eq('client_request_id', dto.clientRequestId)
      .maybeSingle();

    if (existingClaim) {
      return { ...existingClaim, duplicate: true };
    }

    const { data: inserted, error: insertError } = await this.db()
      .from('customer_order_claims')
      .insert({
        order_id: orderId,
        customer_id: customerId,
        order_item_id: dto.orderItemId ?? null,
        submitted_by: profileId,
        client_request_id: dto.clientRequestId,
        claim_type: dto.claimType,
        description: cleanDescription,
      })
      .select('*')
      .single();

    if (insertError || !inserted) {
      this.throwDatabaseError(insertError ?? {}, 'Unable to submit claim');
    }

    return { ...inserted, duplicate: false };
  }

  private normalizePayoutPreference(dto: CreateCustomerClaimDto): {
    payoutMethod: 'upi' | 'bank_transfer' | null;
    payoutDetails: Record<string, string> | null;
  } {
    if (!dto.payoutMethod) {
      return { payoutMethod: null, payoutDetails: null };
    }
    const details = dto.payoutDetails ?? {};
    if (dto.payoutMethod === 'upi') {
      const upiId = String(details.upiId ?? '').trim();
      if (!/^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/.test(upiId)) {
        throw new BadRequestException('Enter a valid UPI ID (e.g. yourname@upi)');
      }
      return { payoutMethod: 'upi', payoutDetails: { upiId } };
    }
    const accountHolder = String(details.accountHolder ?? '').trim();
    const ifsc = String(details.ifsc ?? '').trim().toUpperCase();
    const rawAcc = String(details.accountNumber ?? details.accountLast4 ?? '').replace(/\D/g, '');
    if (accountHolder.length < 2) {
      throw new BadRequestException('Enter account holder name for bank transfer');
    }
    if (rawAcc.length < 4) {
      throw new BadRequestException('Enter a valid bank account number (at least 4 digits)');
    }
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) {
      throw new BadRequestException('Enter a valid 11-character IFSC code (e.g. HDFC0001234)');
    }
    return {
      payoutMethod: 'bank_transfer',
      payoutDetails: {
        accountHolder,
        accountLast4: rawAcc.slice(-4),
        ifsc,
      },
    };
  }

  async create(profileId: string, orderId: string, dto: CreateCustomerClaimDto) {
    const payout = this.normalizePayoutPreference(dto);
    let { data, error } = await this.db().rpc(
      'create_customer_order_claim_atomic',
      {
        p_order_id: orderId,
        p_profile_id: profileId,
        p_claim_type: dto.claimType,
        p_description: dto.description,
        p_order_item_id: dto.orderItemId ?? null,
        p_client_request_id: dto.clientRequestId,
      },
    );

    if (this.isMissingOnConflictConstraint(error)) {
      data = await this.createClaimFallback(profileId, orderId, dto);
      error = null;
    }

    if (error || !data) {
      this.throwDatabaseError(error ?? {}, 'Unable to submit claim');
    }

    if (payout.payoutMethod && (data as any)?.id) {
      try {
        await this.db()
          .from('customer_order_claims')
          .update({
            payout_method: payout.payoutMethod,
            payout_details: payout.payoutDetails,
          })
          .eq('id', (data as any).id);
        (data as any).payout_method = payout.payoutMethod;
        (data as any).payout_details = payout.payoutDetails;
      } catch {}
    }

    try {
      if (typeof (this.supabase as any)?.createAndBroadcastNotification === 'function') {
        await (this.supabase as any).createAndBroadcastNotification({
          profileId,
          orderId,
          notificationType: 'claim.submitted',
          title: 'Claim Submitted',
          body: `Claim submitted for order: ${dto.description.slice(0, 50)}`,
          data: { orderId, claimId: (data as any)?.id },
          channels: [`customer:${profileId}`, `user:${profileId}`],
        });
      }
      await this.supabase.broadcastEvent('admin:operations', 'CLAIM_SUBMITTED', {
        orderId,
        claimId: (data as any)?.id,
        timestamp: new Date().toISOString(),
      });
    } catch (broadcastErr) {
      console.warn('[CLAIM_CREATE_BROADCAST_WARNING]', broadcastErr);
    }

    return data;
  }


  private async attachSignedUrlsToPhotos(photos: any[]) {
    return Promise.all(
      (photos ?? []).map(async (photo: any) => {
        try {
          if (!this.db()?.storage) {
            console.log('[CLAIM_PHOTO_READ]', {
              claimId: photo.claim_id,
              photoId: photo.id,
              storagePath: photo.storage_path,
              signedUrlGenerated: false,
              expiresIn: 3600,
              supabaseError: 'Storage client not available',
            });
            return {...photo, signedUrl: null};
          }
          const signed = await this.db()
            .storage.from('customer-claim-photos')
            .createSignedUrl(photo.storage_path, 3600);
          const signedUrl = signed.data?.signedUrl ?? null;
          console.log('[CLAIM_PHOTO_READ]', {
            claimId: photo.claim_id,
            photoId: photo.id,
            storagePath: photo.storage_path,
            signedUrlGenerated: Boolean(signedUrl),
            expiresIn: 3600,
            supabaseError: signed.error?.message ?? null,
          });
          return {
            ...photo,
            signedUrl,
          };
        } catch (err: any) {
          console.log('[CLAIM_PHOTO_READ]', {
            claimId: photo.claim_id,
            photoId: photo.id,
            storagePath: photo.storage_path,
            signedUrlGenerated: false,
            expiresIn: 3600,
            supabaseError: err?.message ?? 'Unknown storage error',
          });
          return {...photo, signedUrl: null};
        }
      }),
    );
  }

  async listForOrder(profileId: string, orderId: string) {
    const customerId = await this.requireOwnedOrder(profileId, orderId);
    const { data, error } = await this.db()
      .from('customer_order_claims')
      .select('*,customer_claim_photos(*)')
      .eq('order_id', orderId)
      .eq('customer_id', customerId)
      .order('created_at', { ascending: false });

    if (error) {
      throw new BadRequestException('Unable to load claims');
    }

    const claims = data ?? [];
    return Promise.all(
      claims.map(async (claim: any) => ({
        ...claim,
        customer_claim_photos: await this.attachSignedUrlsToPhotos(
          claim.customer_claim_photos ?? [],
        ),
      })),
    );
  }

  async getOne(profileId: string, claimId: string) {
    const customerId = await this.customerId(profileId);
    const { data, error } = await this.db()
      .from('customer_order_claims')
      .select('*,customer_claim_photos(*)')
      .eq('id', claimId)
      .eq('customer_id', customerId)
      .maybeSingle();

    if (error || !data) {
      throw new NotFoundException('Claim not found');
    }

    return {
      ...data,
      customer_claim_photos: await this.attachSignedUrlsToPhotos(
        data.customer_claim_photos ?? [],
      ),
    };
  }

  async createPhotoUpload(profileId: string, claimId: string, fileName: string) {
    const claim = await this.getOne(profileId, claimId);

    if (!['submitted', 'under_review'].includes(claim.status)) {
      throw new ConflictException(
        `Photos cannot be added while claim is ${claim.status}`,
      );
    }

    const extension = fileName.split('.').pop()?.toLowerCase() ?? '';
    if (!['jpg', 'jpeg', 'png', 'webp'].includes(extension)) {
      throw new BadRequestException(
        'Claim photograph must be JPG, JPEG, PNG, or WEBP',
      );
    }

    const path = `${profileId}/${claimId}/${randomUUID()}.${extension}`;
    const { data, error } = await this.db()
      .storage.from('customer-claim-photos')
      .createSignedUploadUrl(path);

    if (error || !data) {
      throw new BadRequestException(
        error?.message ?? 'Unable to create claim photo upload URL',
      );
    }

    return {
      path,
      signedUrl: data.signedUrl,
      token: data.token,
    };
  }

  async attachPhoto(profileId: string, claimId: string, photoPath: string) {
    let { data, error } = await this.db().rpc(
      'attach_customer_claim_photo_atomic',
      {
        p_claim_id: claimId,
        p_profile_id: profileId,
        p_storage_path: photoPath,
      },
    );

    if (this.isMissingOnConflictConstraint(error)) {
      const claim = await this.getOne(profileId, claimId);
      if (!['submitted', 'under_review'].includes(claim.status)) {
        throw new ConflictException(
          `Photos cannot be added while claim is ${claim.status}`,
        );
      }

      const { data: existingPhoto } = await this.db()
        .from('customer_claim_photos')
        .select('*')
        .eq('storage_path', photoPath)
        .maybeSingle();

      if (existingPhoto) {
        return existingPhoto;
      }

      const { data: insertedPhoto, error: insertPhotoErr } = await this.db()
        .from('customer_claim_photos')
        .insert({
          claim_id: claimId,
          storage_path: photoPath,
          uploaded_by: profileId,
        })
        .select('*')
        .single();

      if (insertPhotoErr || !insertedPhoto) {
        this.throwDatabaseError(insertPhotoErr ?? {}, 'Unable to attach claim photograph');
      }
      data = insertedPhoto;
      error = null;
    }

    if (error || !data) {
      this.throwDatabaseError(error ?? {}, 'Unable to attach claim photograph');
    }

    return data;
  }
}

