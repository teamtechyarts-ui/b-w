import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class DeliveryProofUploadDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName!: string;
}

export class CompleteDeliveryDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  otp!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1024)
  photoPath?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude?: number;
}
