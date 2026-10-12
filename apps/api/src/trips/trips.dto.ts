import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  Equals,
  IsArray,
  IsDate,
  IsInt,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class LatLngDto {
  @ApiProperty({ example: 6.3703 }) @IsLatitude() lat: number;
  @ApiProperty({ example: 2.3912 }) @IsLongitude() lng: number;
}

export class CreateTripDto {
  @ApiProperty() @IsString() @MaxLength(120) originLabel: string;
  @ApiProperty() @IsString() @MaxLength(120) destinationLabel: string;
  @ApiProperty() @ValidateNested() @Type(() => LatLngDto) origin: LatLngDto;
  @ApiProperty() @ValidateNested() @Type(() => LatLngDto) destination: LatLngDto;

  @ApiProperty() @Type(() => Date) @IsDate() departureAt: Date;

  @ApiProperty({ required: false, description: "Fin de la plage horaire si le départ est flexible" })
  @IsOptional() @Type(() => Date) @IsDate() flexibleUntil?: Date;

  @ApiProperty({ minimum: 1, maximum: 8 }) @IsInt() @Min(1) @Max(8) seats: number;

  @ApiProperty({ required: false, default: 10 }) @IsOptional() @IsInt() @Min(0) @Max(60) maxDetourMin?: number;

  @ApiProperty({ required: false, description: 'Participation en FCFA ; par défaut le montant recommandé' })
  @IsOptional() @IsInt() fareXof?: number;

  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(300) notes?: string;

  @ApiProperty() @IsUUID() vehicleId: string;

  @ApiProperty({ description: 'Le conducteur déclare effectuer ce trajet indépendamment des réservations' })
  @Equals(true, { message: 'Vous devez déclarer que ce trajet était déjà prévu' })
  preexistingDeclared: boolean;
}

export class UpdateTripDto {
  @IsOptional() @Type(() => Date) @IsDate() departureAt?: Date;
  @IsOptional() @IsInt() @Min(1) @Max(8) seats?: number;
  @IsOptional() @IsInt() fareXof?: number;
  @IsOptional() @IsString() @MaxLength(300) notes?: string;
  @IsOptional() @IsInt() @Min(0) @Max(60) maxDetourMin?: number;
}

export class CreateRecurringTripDto {
  @ApiProperty() @IsString() @MaxLength(120) originLabel: string;
  @ApiProperty() @IsString() @MaxLength(120) destinationLabel: string;
  @ApiProperty() @ValidateNested() @Type(() => LatLngDto) origin: LatLngDto;
  @ApiProperty() @ValidateNested() @Type(() => LatLngDto) destination: LatLngDto;

  @ApiProperty({ example: [1, 2, 3, 4, 5], description: '1 = lundi … 7 = dimanche' })
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(7) @ArrayUnique() @IsInt({ each: true }) @Min(1, { each: true }) @Max(7, { each: true })
  weekdays: number[];

  @ApiProperty({ example: '07:30', description: 'Heure locale (Bénin)' })
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/, { message: 'Heure attendue au format HH:mm' })
  departureTime: string;

  @ApiProperty({ minimum: 1, maximum: 8 }) @IsInt() @Min(1) @Max(8) seats: number;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() @Min(0) @Max(60) maxDetourMin?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsInt() fareXof?: number;
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(300) notes?: string;
  @ApiProperty() @IsUUID() vehicleId: string;
  @ApiProperty({ required: false }) @IsOptional() @Type(() => Date) @IsDate() validUntil?: Date;
  @ApiProperty() @Equals(true, { message: 'Vous devez déclarer que ce trajet était déjà prévu' }) preexistingDeclared: boolean;
}

export class NearbyQuery {
  @Type(() => Number) @IsLatitude() lat: number;
  @Type(() => Number) @IsLongitude() lng: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(100) @Max(20000) radiusM?: number;
}

export class CreateMeetingPointDto {
  @IsString() @MaxLength(120) name: string;
  @IsString() @MaxLength(80) zone: string;
  @ValidateNested() @Type(() => LatLngDto) location: LatLngDto;
}
