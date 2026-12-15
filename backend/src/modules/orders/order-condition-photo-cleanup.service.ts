import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { SupabaseService } from '../supabase/supabase.service';
import { ORDER_CONDITION_PHOTOS_BUCKET } from './order-condition-photos.service';

const CLEANUP_INTERVAL_MS = 60 * 60 * 1000; // Hourly
const LEASE_NAME = 'order_condition_photo_cleanup';
const LEASE_TTL_SECONDS = 300;

@Injectable()
export class OrderConditionPhotoCleanupService
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(OrderConditionPhotoCleanupService.name);
  private readonly workerId = randomUUID();
  private intervalHandle: NodeJS.Timeout | null = null;
  private holdsLease = false;

  constructor(private readonly s: SupabaseService) {}

  private shouldRunWorker(): boolean {
    if (process.env.NODE_ENV === 'test' || process.env.JEST_WORKER_ID) {
      return false;
    }
    return process.env.DISABLE_PHOTO_CLEANUP_WORKER !== 'true';
  }

  onModuleInit() {
    if (!this.shouldRunWorker()) {
      return;
    }
    this.intervalHandle = setInterval(() => {
      this.runCleanupBatch().catch(err => {
        this.logger.warn(
          `[PhotoCleanup] Scheduled sweep failed: ${err?.message || err}`,
        );
      });
    }, CLEANUP_INTERVAL_MS);
    if (typeof this.intervalHandle.unref === 'function') {
      this.intervalHandle.unref();
    }
  }

  async onModuleDestroy() {
    if (this.intervalHandle) {
      clearInterval(this.intervalHandle);
      this.intervalHandle = null;
    }
    if (this.holdsLease) {
      await this.releaseLease().catch(() => {});
    }
  }

  private async acquireLease(): Promise<boolean> {
    try {
      const { data, error } = await this.s.admin.rpc(
        'acquire_or_renew_worker_lease',
        {
          p_lease_name: LEASE_NAME,
          p_holder_id: this.workerId,
          p_ttl_seconds: LEASE_TTL_SECONDS,
        },
      );
      if (error) {
        return false;
      }
      const row = Array.isArray(data) ? data[0] : data;
      const acquired = Boolean(
        row && row.holder_id === this.workerId && row.acquired !== false,
      );
      this.holdsLease = acquired;
      return acquired;
    } catch {
      return false;
    }
  }

  private async releaseLease(): Promise<void> {
    try {
      await this.s.admin.rpc('release_worker_lease', {
        p_lease_name: LEASE_NAME,
        p_holder_id: this.workerId,
      });
    } finally {
      this.holdsLease = false;
    }
  }

  async runCleanupBatch(
    batchSize = 100,
  ): Promise<{ acquired: boolean; deletedCount: number }> {
    const acquired = await this.acquireLease();
    if (!acquired) {
      return { acquired: false, deletedCount: 0 };
    }

    let deletedCount = 0;
    try {
      const db = this.s.admin;
      const nowIso = new Date().toISOString();

      const { data: expiredRows, error: queryErr } = await db
        .from('order_condition_photos')
        .select('id, storage_path')
        .lte('expires_at', nowIso)
        .is('deleted_at', null)
        .order('expires_at', { ascending: true })
        .limit(batchSize);

      if (queryErr || !Array.isArray(expiredRows) || expiredRows.length === 0) {
        return { acquired: true, deletedCount: 0 };
      }

      const paths = expiredRows
        .map((r: any) => r.storage_path)
        .filter((p: unknown): p is string => typeof p === 'string' && p.length > 0);

      if (paths.length > 0 && db.storage?.from) {
        const { error: removeErr } = await db.storage
          .from(ORDER_CONDITION_PHOTOS_BUCKET)
          .remove(paths);

        if (removeErr) {
          this.logger.warn(
            `[PhotoCleanup] Storage removal error: ${removeErr.message}`,
          );
          return { acquired: true, deletedCount: 0 };
        }
      }

      const ids = expiredRows.map((r: any) => r.id);
      const { error: updateErr } = await db
        .from('order_condition_photos')
        .update({ deleted_at: nowIso })
        .in('id', ids);

      if (updateErr) {
        this.logger.warn(
          `[PhotoCleanup] Failed to mark deleted_at: ${updateErr.message}`,
        );
        return { acquired: true, deletedCount: 0 };
      }

      deletedCount = ids.length;
      this.logger.log(`[PhotoCleanup] cleanedCount=${deletedCount}`);
      return { acquired: true, deletedCount };
    } finally {
      await this.releaseLease().catch(() => {});
    }
  }
}
