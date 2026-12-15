import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Throttle } from '@nestjs/throttler';
import { CancelOrderDto } from './dto/cancel-order.dto';
import { CreateOrderDto } from './dto/create-order.dto';
import {
  AttachConditionPhotoDto,
  CreateConditionPhotoUploadDto,
} from './dto/condition-photo.dto';
import { OrderConditionPhotosService } from './order-condition-photos.service';
import { OrdersService } from './orders.service';

@Controller('orders')
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly conditionPhotos: OrderConditionPhotosService,
  ) {}

  @Get('serviceability')
  async checkServiceability(
    @Req() req: any,
    @Query('pickupAddressId') pickupAddressId: string,
  ) {
    if (!pickupAddressId) {
      throw new BadRequestException('pickupAddressId is required');
    }
    const result = await this.orders.checkServiceability(
      req.user.id,
      pickupAddressId,
    );
    if (!result.serviceable && result.reason === 'INVALID_PINCODE') {
      throw new BadRequestException({
        statusCode: 400,
        message: result.message || 'Please enter a valid 6-digit pincode.',
        error: 'INVALID_PINCODE',
      });
    }
    return result;
  }

  @Get()
  list(
    @Req() req: any,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    const parsedLimit = limit ? Math.min(Math.max(1, parseInt(limit, 10) || 50), 100) : undefined;
    const parsedOffset = offset ? Math.max(0, parseInt(offset, 10) || 0) : undefined;
    return this.orders.listMine(
      req.user.id,
      parsedLimit,
      parsedOffset,
    );
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post()
  create(
    @Req() req: any,
    @Body() dto: CreateOrderDto,
  ) {
    return this.orders.create(
      req.user.id,
      dto,
    );
  }

  @Post(':id/cancel')
  cancel(
    @Req() req: any,
    @Param('id', ParseUUIDPipe)
    id: string,
    @Body() dto: CancelOrderDto,
  ) {
    return this.orders.cancel(
      req.user.id,
      id,
      dto.reason,
    );
  }

  @UseGuards(RolesGuard)
  @Roles('admin', 'manager')
  @Post(':id/claim-period')
  activateClaimPeriod(
    @Param('id', ParseUUIDPipe)
    id: string,
  ) {
    return this.orders.activateClaimPeriod(
      id,
    );
  }

  @UseGuards(RolesGuard)
  @Roles('admin', 'manager')
  @Post(':id/complete-claim-period')
  completeClaimPeriod(
    @Param('id', ParseUUIDPipe)
    id: string,
  ) {
    return this.orders.completeClaimPeriod(
      id,
    );
  }

  @Get(':id/status-history')
  history(
    @Req() req: any,
    @Param('id', ParseUUIDPipe)
    id: string,
  ) {
    return this.orders.history(
      req.user.id,
      id,
    );
  }

  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('condition-photos/upload-url')
  createCheckoutConditionPhotoUploadUrl(
    @Req() req: any,
    @Body() dto: CreateConditionPhotoUploadDto,
  ) {
    return this.conditionPhotos.createCheckoutUploadUrl(
      req.user.id,
      dto.fileName,
    );
  }

  @Post(':id/condition-photos/upload-url')
  createOrderConditionPhotoUploadUrl(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateConditionPhotoUploadDto,
  ) {
    return this.conditionPhotos.createOrderUploadUrl(
      req.user.id,
      id,
      dto.fileName,
      dto.uploaderRole,
    );
  }

  @Post(':id/condition-photos')
  attachOrderConditionPhoto(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AttachConditionPhotoDto,
  ) {
    return this.conditionPhotos.attachOrderPhoto(
      req.user.id,
      id,
      dto.storagePath,
      dto.caption,
      dto.orderItemId,
    );
  }

  @Get(':id/condition-photos/:photoId/view-url')
  getOrderConditionPhotoViewUrl(
    @Req() req: any,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('photoId', ParseUUIDPipe) photoId: string,
  ) {
    return this.conditionPhotos.getSignedPhotoUrlForRequester(
      req.user.id,
      id,
      photoId,
    );
  }

  @Get(':id')
  one(
    @Req() req: any,
    @Param('id', ParseUUIDPipe)
    id: string,
  ) {
    return this.orders.getById(
      req.user.id,
      id,
    );
  }
}
