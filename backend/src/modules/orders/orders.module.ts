import { Module } from '@nestjs/common';
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { OrderConditionPhotosService } from './order-condition-photos.service';
import { OrderConditionPhotoCleanupService } from './order-condition-photo-cleanup.service';
import { SupabaseModule } from '../supabase/supabase.module';
import { GrowthModule } from '../growth/growth.module';
import { PackagesModule } from '../packages/packages.module';

@Module({
  imports: [SupabaseModule, GrowthModule, PackagesModule],
  controllers: [OrdersController],
  providers: [
    OrdersService,
    OrderConditionPhotosService,
    OrderConditionPhotoCleanupService,
  ],
  exports: [OrdersService, OrderConditionPhotosService],
})
export class OrdersModule {}
