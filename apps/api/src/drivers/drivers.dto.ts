import { ApiProperty } from '@nestjs/swagger';
import { DocumentType, VerificationStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ALLOWED_UPLOAD_TYPES } from '../storage/storage.service';

export class UploadUrlDto {
  @ApiProperty({ enum: ALLOWED_UPLOAD_TYPES })
  @IsIn(ALLOWED_UPLOAD_TYPES as unknown as string[])
  contentType: string;
}

export class RegisterDocumentDto {
  @ApiProperty({ enum: DocumentType })
  @IsEnum(DocumentType)
  type: DocumentType;

  @ApiProperty({ description: 'Clé renvoyée par upload-url' })
  @IsString()
  @MaxLength(200)
  storageKey: string;

  @ApiProperty({ required: false, description: "Date d'expiration de la pièce" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  expiresAt?: Date;

  @ApiProperty({ required: false })
  @IsOptional()
  @IsUUID()
  vehicleId?: string;
}

export class VehicleDto {
  @ApiProperty({ example: 'AB 1234 RB' })
  @Matches(/^[A-Za-z0-9 -]{3,15}$/, { message: 'Plaque invalide' })
  plate: string;

  @ApiProperty() @IsString() @MaxLength(40) brand: string;
  @ApiProperty() @IsString() @MaxLength(40) model: string;
  @ApiProperty() @IsString() @MaxLength(30) color: string;

  @ApiProperty({ minimum: 1, maximum: 9, description: 'Places passagers hors conducteur' })
  @IsInt()
  @Min(1)
  @Max(9)
  seats: number;
}

export class ReviewDriverDto {
  @ApiProperty({ enum: [VerificationStatus.VERIFIED, VerificationStatus.TO_COMPLETE, VerificationStatus.REJECTED] })
  @IsIn([VerificationStatus.VERIFIED, VerificationStatus.TO_COMPLETE, VerificationStatus.REJECTED])
  decision: 'VERIFIED' | 'TO_COMPLETE' | 'REJECTED';

  @ApiProperty({ required: false, description: 'Motif, obligatoire pour un refus ou une demande de complément' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}
