import { Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDate, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { LatLngDto } from '../trips/trips.dto';
import type { SearchParams } from './matching.service';

class SavedFiltersDto {
  @IsOptional() @IsInt() @Min(0) minFareXof?: number;
  @IsOptional() @IsInt() @Min(0) maxFareXof?: number;
  @IsOptional() @IsNumber() @Min(1) @Max(5) minRating?: number;
  @IsOptional() @IsString() @MaxLength(40) vehicleBrand?: string;
  @IsOptional() @IsString() @MaxLength(40) vehicleColor?: string;
  @IsOptional() @IsBoolean() verifiedOnly?: boolean;
  @IsOptional() @IsIn(['AUTOMATIC', 'MANUAL']) bookingMode?: 'AUTOMATIC' | 'MANUAL';
  @IsOptional() @IsIn(['relevance', 'price', 'time']) sort?: 'relevance' | 'price' | 'time';
}

export class CreateSavedSearchDto {
  @ApiProperty({ required: false }) @IsOptional() @IsString() @MaxLength(60) name?: string;
  @ValidateNested() @Type(() => LatLngDto) origin: LatLngDto;
  @ValidateNested() @Type(() => LatLngDto) destination: LatLngDto;
  @IsOptional() @IsString() @MaxLength(120) originLabel?: string;
  @IsOptional() @IsString() @MaxLength(120) destinationLabel?: string;
  /** Heure souhaitée ; sans date, la recherche porte sur les prochaines heures. */
  @IsOptional() @Type(() => Date) @IsDate() departAt?: Date;
  @IsOptional() @IsInt() @Min(1) @Max(4) seats?: number;
  @IsOptional() @IsInt() @Min(200) @Max(10_000) radiusM?: number;
  @IsOptional() @ValidateNested() @Type(() => SavedFiltersDto) filters?: SavedFiltersDto;
  /** Prévenir quand un nouveau trajet correspond (par défaut oui). */
  @IsOptional() @IsBoolean() alerts?: boolean;
}

/** Contenu stocké dans `SavedSearch.criteria`. `saved: true` distingue une recherche sauvegardée d'une simple alerte. */
export interface SavedCriteria {
  saved: true;
  alerts: boolean;
  origin: { lat: number; lng: number };
  destination: { lat: number; lng: number };
  originLabel?: string;
  destinationLabel?: string;
  departAt?: string;
  seats: number;
  radiusM: number;
  filters: Record<string, unknown>;
}

const AHEAD_WINDOW_MIN = 12 * 60;
const SAVED_FILTER = { path: ['saved'], equals: true } as const;

export function buildCriteria(dto: CreateSavedSearchDto): SavedCriteria {
  const filters = Object.fromEntries(Object.entries(dto.filters ?? {}).filter(([, v]) => v !== undefined));
  return {
    saved: true,
    alerts: dto.alerts ?? true,
    origin: { lat: dto.origin.lat, lng: dto.origin.lng },
    destination: { lat: dto.destination.lat, lng: dto.destination.lng },
    ...(dto.originLabel ? { originLabel: dto.originLabel } : {}),
    ...(dto.destinationLabel ? { destinationLabel: dto.destinationLabel } : {}),
    ...(dto.departAt ? { departAt: dto.departAt.toISOString() } : {}),
    seats: dto.seats ?? 1,
    radiusM: dto.radiusM ?? 1500,
    filters,
  };
}

/** Recherche à rejouer pour une recherche sauvegardée ; sans date, on regarde les 12 prochaines heures. */
export function criteriaToParams(c: SavedCriteria, now: Date): SearchParams | null {
  let departAt: Date;
  let windowMin: number;
  if (c.departAt) {
    departAt = new Date(c.departAt);
    if (Number.isNaN(departAt.getTime()) || departAt.getTime() < now.getTime()) return null; // périmée
    windowMin = 90;
  } else {
    departAt = new Date(now.getTime() + (AHEAD_WINDOW_MIN / 2) * 60_000);
    windowMin = AHEAD_WINDOW_MIN / 2;
  }
  return {
    originLat: c.origin.lat,
    originLng: c.origin.lng,
    destLat: c.destination.lat,
    destLng: c.destination.lng,
    departAt,
    windowMin,
    seats: c.seats,
    maxWalkM: c.radiusM,
    ...(c.filters as Partial<SearchParams>),
  };
}

@Injectable()
export class SavedSearchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async create(userId: string, dto: CreateSavedSearchDto) {
    const max = await this.settings.maxSavedSearches();
    const count = await this.prisma.savedSearch.count({ where: { userId, active: true, criteria: SAVED_FILTER } });
    if (count >= max) throw new UnprocessableEntityException(`${max} recherches sauvegardées au maximum`);
    return this.prisma.savedSearch.create({
      data: { userId, name: dto.name ?? null, criteria: buildCriteria(dto) as unknown as Prisma.InputJsonValue },
      select: { id: true, name: true, criteria: true, createdAt: true },
    });
  }

  list(userId: string) {
    return this.prisma.savedSearch.findMany({
      where: { userId, active: true, criteria: SAVED_FILTER },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, name: true, criteria: true, createdAt: true },
    });
  }

  async remove(userId: string, id: string) {
    const res = await this.prisma.savedSearch.updateMany({ where: { id, userId, active: true, criteria: SAVED_FILTER }, data: { active: false } });
    if (res.count !== 1) throw new NotFoundException();
  }
}
