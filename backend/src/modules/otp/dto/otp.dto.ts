import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

export class CreateOrderOtpDto {
  @IsIn(['pickup', 'delivery'])
  otpType!: string;
}

export class VerifyOrderOtpDto extends CreateOrderOtpDto {
  @IsString()
  @Length(4, 10)
  otp!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  photoPaths?: string[];

  @IsOptional()
  @IsString()
  photoPath?: string;
}
