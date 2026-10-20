import { BadRequestException } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsDate, IsIn, IsInt, IsLatitude, IsLongitude, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import type { SearchParams } from './matching.service';

const MAX_RANGE_MIN = 24 * 60;
const toBool = ({ value }: { value: unknown }) => (value === 'true' || value === true ? true : value === 'false' || value === false ? false : value);

/** Paramètres de `GET /trips/search` (spec 7.1 et 7.4). */
export class TripSearchQueryDto {
  @ApiProperty() @Type(() => Number) @IsLatitude() originLat: number;
  @ApiProperty() @Type(() => Number) @IsLongitude() originLng: number;
  @ApiProperty() @Type(() => Number) @IsLatitude() destLat: number;
  @ApiProperty() @Type(() => Number) @IsLongitude() destLng: number;

  @ApiProperty({ required: false, description: "Heure souhaitée ; ignorée si departFrom et departTo sont fournis" })
  @ValidateIf((o: TripSearchQueryDto) => !o.departFrom && !o.departTo) @Type(() => Date) @IsDate() departAt?: Date;
  @ApiProperty({ required: false, description: 'Début de la plage horaire acceptable' })
  @ValidateIf((o: TripSearchQueryDto) => !!o.departFrom || !!o.departTo) @Type(() => Date) @IsDate() departFrom?: Date;
  @ApiProperty({ required: false, description: 'Fin de la plage horaire acceptable' })
  @ValidateIf((o: TripSearchQueryDto) => !!o.departFrom || !!o.departTo) @Type(() => Date) @IsDate() departTo?: Date;
  @ApiProperty({ required: false, description: 'Demi-fenêtre autour de departAt, en minutes' })
  @IsOptional() @Type(() => Number) @IsInt() @Min(15) @Max(240) windowMin?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(4) seats?: number;
  /** Rayon de tolérance autour du départ / de l'arrivée, en mètres. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(200) @Max(10_000) originRadiusM?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(200) @Max(10_000) destRadiusM?: number;

  @IsOptional() @Type(() => Number) @IsInt() @Min(0) minFareXof?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) maxFareXof?: number;
  @IsOptional() @Type(() => Number) @IsNumber() @Min(1) @Max(5) minRating?: number;
  @IsOptional() @IsString() @MaxLength(40) vehicleBrand?: string;
  @IsOptional() @IsString() @MaxLength(40) vehicleColor?: string;
  @IsOptional() @Transform(toBool) @IsBoolean() verifiedOnly?: boolean;
  @ApiProperty({ required: false, enum: ['AUTOMATIC', 'MANUAL'], description: 'Mode de réservation : AUTOMATIC = confirmation immédiate' })
  @IsOptional() @IsIn(['AUTOMATIC', 'MANUAL']) bookingMode?: 'AUTOMATIC' | 'MANUAL';
  @ApiProperty({ required: false, description: "Arrivée estimée avant cette heure" })
  @IsOptional() @Type(() => Date) @IsDate() arriveBefore?: Date;
  @IsOptional() @IsIn(['relevance', 'price', 'time']) sort?: 'relevance' | 'price' | 'time';
}

/** Convertit la requête en paramètres de recherche ; une plage horaire devient « milieu ± demi-durée ». */
export function toSearchParams(q: TripSearchQueryDto): SearchParams {
  let departAt = q.departAt;
  let windowMin = q.windowMin ?? 60;
  if (q.departFrom || q.departTo) {
    if (!q.departFrom || !q.departTo) throw new BadRequestException('Indiquez le début et la fin de la plage horaire');
    const span = q.departTo.getTime() - q.departFrom.getTime();
    if (span <= 0) throw new BadRequestException('La fin de la plage horaire doit suivre son début');
    if (span > MAX_RANGE_MIN * 60_000) throw new BadRequestException('La plage horaire ne peut pas dépasser 24 heures');
    departAt = new Date(q.departFrom.getTime() + span / 2);
    windowMin = Math.max(1, Math.ceil(span / 2 / 60_000));
  }
  if (!departAt) throw new BadRequestException("Indiquez l'heure de départ souhaitée");
  if (q.minFareXof !== undefined && q.maxFareXof !== undefined && q.minFareXof > q.maxFareXof) {
    throw new BadRequestException('Le prix minimal dépasse le prix maximal');
  }
  const radius = Math.max(q.originRadiusM ?? 1500, q.destRadiusM ?? 1500);
  return {
    originLat: q.originLat,
    originLng: q.originLng,
    destLat: q.destLat,
    destLng: q.destLng,
    departAt,
    windowMin,
    seats: q.seats ?? 1,
    maxWalkM: radius,
    originRadiusM: q.originRadiusM ?? 1500,
    destRadiusM: q.destRadiusM ?? 1500,
    minFareXof: q.minFareXof,
    maxFareXof: q.maxFareXof,
    minRating: q.minRating,
    vehicleBrand: q.vehicleBrand?.trim() || undefined,
    vehicleColor: q.vehicleColor?.trim() || undefined,
    verifiedOnly: q.verifiedOnly,
    bookingMode: q.bookingMode,
    arriveBefore: q.arriveBefore,
    sort: q.sort,
  };
}
