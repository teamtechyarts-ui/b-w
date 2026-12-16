import { ArrayMinSize, IsArray, IsIn, IsObject, IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class CreateCustomerClaimDto {
  @IsUUID()
  clientRequestId!: string;

  @IsIn(['damage', 'missing_item', 'quality', 'delivery', 'other'])
  claimType!: string;

  @IsString()
  @Length(10, 4000)
  description!: string;

  @IsOptional()
  @IsUUID()
  orderItemId?: string;

  @IsArray({ message: 'Please attach at least one photo showing the issue to raise a claim' })
  @ArrayMinSize(1, { message: 'Please attach at least one photo showing the issue to raise a claim' })
  @IsString({ each: true })
  photoPaths!: string[];

  @IsOptional()
  @IsIn(['upi', 'bank_transfer'])
  payoutMethod?: 'upi' | 'bank_transfer';

  @IsOptional()
  @IsObject()
  payoutDetails?: Record<string, any>;
}

export class CreateClaimPhotoUploadDto {
  @IsString()
  @Length(1, 255)
  fileName!: string;
}

export class AttachClaimPhotoDto {
  @IsString()
  @Length(1, 1024)
  photoPath!: string;
}
