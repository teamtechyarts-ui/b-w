import { Body, Controller, Param, Post, Req } from '@nestjs/common';
import { OtpService } from './otp.service';
import { CreateOrderOtpDto, VerifyOrderOtpDto } from './dto/otp.dto';

@Controller('orders/:orderId')
export class OtpController {
  constructor(private o: OtpService) {}

  @Post('otp')
  create(
    @Req() r: any,
    @Param('orderId') id: string,
    @Body() d: CreateOrderOtpDto,
  ) {
    return this.o.create(r.user.id, id, d.otpType);
  }

  @Post('otp/verify')
  verify(
    @Req() r: any,
    @Param('orderId') id: string,
    @Body() d: VerifyOrderOtpDto,
  ) {
    const photos =
      d.photoPaths && d.photoPaths.length > 0
        ? d.photoPaths
        : d.photoPath
          ? [d.photoPath]
          : undefined;
    return this.o.verify(r.user.id, id, d.otpType, d.otp, photos);
  }
}
