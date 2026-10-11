import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, Matches, Length, MaxLength, MinLength } from 'class-validator';

// Format E.164 ; le Bénin utilise +229 suivi de 10 chiffres depuis 2024.
const E164 = /^\+[1-9]\d{7,14}$/;

export class RequestOtpDto {
  @ApiProperty({ example: '+22901xxxxxxxx' })
  @Matches(E164, { message: 'Numéro de téléphone invalide (format international attendu)' })
  phone: string;
}

export class VerifyOtpDto {
  @ApiProperty({ example: '+22901xxxxxxxx' })
  @Matches(E164, { message: 'Numéro de téléphone invalide (format international attendu)' })
  phone: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(6, 6)
  code: string;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  deviceInfo?: string;
}

export class RefreshDto {
  @ApiProperty()
  @IsString()
  @MinLength(20)
  refreshToken: string;
}
