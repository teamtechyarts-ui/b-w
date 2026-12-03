import { IsNotEmpty, IsOptional, IsString } from 'class-validator';

export class GoogleSignInDto {
  @IsString()
  @IsNotEmpty({ message: 'Google ID token is required' })
  idToken!: string;

  @IsOptional()
  @IsString()
  nonce?: string;
}
