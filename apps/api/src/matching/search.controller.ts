import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UnprocessableEntityException, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsDate, IsInt, IsLatitude, IsLongitude, IsOptional, Max, Min, ValidateNested } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma/prisma.service';
import { LatLngDto } from '../trips/trips.dto';
import { MatchingService } from './matching.service';

class SearchQueryDto {
  @Type(() => Number) @IsLatitude() originLat: number;
  @Type(() => Number) @IsLongitude() originLng: number;
  @Type(() => Number) @IsLatitude() destLat: number;
  @Type(() => Number) @IsLongitude() destLng: number;

  @Type(() => Date) @IsDate() departAt: Date;

  /** Demi-fenêtre autour de l'heure souhaitée, en minutes. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(15) @Max(240) windowMin?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(4) seats?: number;
  /** Distance maximale à parcourir à pied jusqu'à l'itinéraire, en mètres. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(200) @Max(5000) maxWalkM?: number;
}

class CreateAlertDto {
  @ValidateNested() @Type(() => LatLngDto) origin: LatLngDto;
  @ValidateNested() @Type(() => LatLngDto) destination: LatLngDto;
  /** Heure de départ souhaitée (optionnelle). */
  @IsOptional() @Type(() => Date) @IsDate() departAt?: Date;
  @IsOptional() @IsInt() @Min(1) @Max(4) seats?: number;
}

@ApiTags('search')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('search')
export class SearchController {
  constructor(
    private readonly matching: MatchingService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('trips')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  search(@CurrentUser() u: AuthUser, @Query() q: SearchQueryDto) {
    return this.matching.search(u.id, {
      originLat: q.originLat,
      originLng: q.originLng,
      destLat: q.destLat,
      destLng: q.destLng,
      departAt: q.departAt,
      windowMin: q.windowMin ?? 60,
      seats: q.seats ?? 1,
      maxWalkM: q.maxWalkM ?? 1500,
    });
  }

  /** « Prévenez-moi si un trajet apparaît » : enregistre les critères d'une recherche sans résultat. */
  @Post('alerts')
  async createAlert(@CurrentUser() u: AuthUser, @Body() dto: CreateAlertDto) {
    const active = await this.prisma.savedSearch.count({ where: { userId: u.id, active: true } });
    if (active >= 10) throw new UnprocessableEntityException('10 alertes actives maximum');
    return this.prisma.savedSearch.create({
      data: { userId: u.id, criteria: JSON.parse(JSON.stringify(dto)) },
      select: { id: true, criteria: true, createdAt: true },
    });
  }

  @Get('alerts')
  listAlerts(@CurrentUser() u: AuthUser) {
    return this.prisma.savedSearch.findMany({ where: { userId: u.id, active: true }, orderBy: { createdAt: 'desc' } });
  }

  @Delete('alerts/:id')
  @HttpCode(204)
  async removeAlert(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.prisma.savedSearch.updateMany({ where: { id, userId: u.id }, data: { active: false } });
  }
}
