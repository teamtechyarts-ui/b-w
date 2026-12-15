import { Module } from '@nestjs/common';
import { DriversService } from './drivers.service';
import { DriverDashboardController } from './driver-dashboard.controller';
import { OrdersModule } from '../orders/orders.module';

@Module({
  imports: [OrdersModule],
  providers: [DriversService],
  controllers: [DriverDashboardController],
  exports: [DriversService],
})
export class DriversModule {}
