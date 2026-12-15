import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class CreateConditionPhotoUploadDto {
  @IsString()
  @MaxLength(255)
  fileName!: string;

  @IsOptional()
  @IsString()
  uploaderRole?: 'customer' | 'driver';
}

export class AttachConditionPhotoDto {
  @IsString()
  @MaxLength(1024)
  storagePath!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;

  @IsOptional()
  @IsUUID()
  orderItemId?: string;
}
