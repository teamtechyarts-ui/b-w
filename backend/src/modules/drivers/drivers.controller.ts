import {
  Body,
  Controller,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { DriversService } from './drivers.service';
import { DriverLocationDto } from './dto/driver-location.dto';

@Controller('drivers')
@UseGuards(RolesGuard)
@Roles('driver')
export class DriversController {
  constructor(
    private readonly drivers: DriversService,
  ) {}

  @Post('me/location')
  location(
    @Req() req: any,
    @Body()
    body: DriverLocationDto,
  ) {
    return this.drivers.location(
      req.user.id,
      body.assignmentId,
      body.latitude,
      body.longitude,
      body.accuracyM,
    );
  }

  @Post('me/facility-dropoff')
  bulkFacilityDropoff(@Req() req: any) {
    return this.drivers.bulkFacilityDropoff(req.user.id);
  }
}
