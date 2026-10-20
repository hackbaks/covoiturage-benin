import { ApiProperty, PartialType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDate, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { VehicleDto } from '../drivers/drivers.dto';
import { VEHICLE_PHOTO_MAX, VEHICLE_PHOTO_TYPES } from './vehicles.rules';

export class UpdateVehicleDto extends PartialType(VehicleDto) {
  @ApiProperty({ required: false, description: 'false : le véhicule ne peut plus servir à publier un trajet' })
  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class VehiclePhotoUploadDto {
  @ApiProperty({ enum: VEHICLE_PHOTO_TYPES })
  @IsIn(VEHICLE_PHOTO_TYPES as unknown as string[], { message: 'Format accepté : JPEG ou PNG' })
  contentType: string;
}

export class AddVehiclePhotosDto {
  @ApiProperty({ type: [String], description: `1 à ${VEHICLE_PHOTO_MAX} clés renvoyées par photos/upload-url` })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(VEHICLE_PHOTO_MAX)
  @IsString({ each: true })
  @MaxLength(200, { each: true })
  storageKeys: string[];
}

/** Décision de l'agent de vérification sur UNE pièce d'un véhicule (carte grise, assurance…). */
export class ReviewVehicleDocumentDto {
  @ApiProperty({ enum: ['VERIFIED', 'REJECTED', 'TO_COMPLETE'] })
  @IsIn(['VERIFIED', 'REJECTED', 'TO_COMPLETE'])
  decision: 'VERIFIED' | 'REJECTED' | 'TO_COMPLETE';

  @ApiProperty({ required: false, description: 'Motif communiqué au conducteur, obligatoire pour un refus ou une demande de complément' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  note?: string;

  @ApiProperty({ required: false, description: "Date d'expiration lue sur la pièce, si le conducteur ne l'a pas renseignée ou s'est trompé" })
  @IsOptional()
  @Type(() => Date)
  @IsDate()
  expiresAt?: Date;
}

export class VerifyVehicleDto {
  @ApiProperty({ enum: ['approve', 'reject'] })
  @IsIn(['approve', 'reject'])
  decision: 'approve' | 'reject';

  @ApiProperty({ required: false, description: 'Motif, obligatoire pour un refus' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  reason?: string;
}
