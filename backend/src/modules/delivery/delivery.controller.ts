import {
  Body,
  Controller,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { DeliveryService } from './delivery.service';
import {
  CompleteDeliveryDto,
  DeliveryProofUploadDto,
} from './dto/delivery.dto';

@Controller()
@UseGuards(RolesGuard)
export class DeliveryController {
  constructor(
    private readonly delivery: DeliveryService,
  ) {}

  @Post('orders/:orderId/assign-delivery')
  @Roles('admin', 'manager')
  assign(
    @Req() req: any,
    @Param('orderId', ParseUUIDPipe)
    orderId: string,
  ) {
    return this.delivery.assign(
      req.user.id,
      orderId,
    );
  }

  @Post(
    'orders/:orderId/delivery-proof/upload-url',
  )
  @Roles('driver')
  upload(
    @Req() req: any,
    @Param('orderId', ParseUUIDPipe)
    orderId: string,
    @Body()
    body: DeliveryProofUploadDto,
  ) {
    return this.delivery.createUploadPath(
      req.user.id,
      orderId,
      body.fileName,
    );
  }

  @Post(
    'orders/:orderId/complete-delivery',
  )
  @Roles('driver')
  complete(
    @Req() req: any,
    @Param('orderId', ParseUUIDPipe)
    orderId: string,
    @Body()
    body: CompleteDeliveryDto,
  ) {
    return this.delivery.complete(
      req.user.id,
      orderId,
      body.otp,
      body.photoPath,
      body.latitude,
      body.longitude,
    );
  }
}
