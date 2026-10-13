import { ApiProperty, PartialType } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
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
