import {
  Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CancelCause, TripStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsDate, IsEnum, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DRIVER_DOCUMENTS } from '../legal/legal.constants';
import { LegalGuard, RequireLegal } from '../legal/legal.guard';
import { ReviewsService } from '../reviews/reviews.service';
import { CreateTripReviewDto } from '../reviews/reviews.dto';
import { MAX_PAGE, TripLifecycleService, TripScope } from './trip-lifecycle.service';
import { UpdateTripDto } from './trips.dto';
import { TripsService } from './trips.service';

/** `a,b` ou `a&…=b` (paramètre répété) vers une liste dédoublonnée ; une valeur vide donne une liste vide (donc 400). */
export function splitList({ value }: { value: unknown }): unknown {
  if (value === undefined || value === null) return value;
  const parts = (Array.isArray(value) ? value : [value]).flatMap((v) => String(v).split(',')).map((v) => v.trim()).filter((v) => v !== '');
  return [...new Set(parts)];
}

export class TripListQueryDto {
  @IsOptional() @IsIn(['past', 'current', 'upcoming']) scope?: TripScope;
  @IsOptional() @IsEnum(TripStatus) status?: TripStatus;
  @IsOptional() @Transform(splitList) @ArrayNotEmpty() @ArrayMaxSize(10) @IsEnum(CancelCause, { each: true }) cancelReason?: CancelCause[];
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(MAX_PAGE) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

/** Cycle de vie des trajets du conducteur (spec 6) et historique (12.1). Précède `TripsController`. */
@ApiTags('trips')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('trips')
export class TripLifecycleController {
  constructor(
    private readonly lifecycle: TripLifecycleService,
    private readonly trips: TripsService,
    private readonly reviews: ReviewsService,
  ) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: TripListQueryDto) {
    return this.lifecycle.list(u.id, q);
  }

  @Get('history')
  history(@CurrentUser() u: AuthUser, @Query() q: TripListQueryDto) {
    return this.lifecycle.history(u.id, q);
  }

  @Put(':id')
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTripDto) {
    return this.trips.update(u.id, id, dto);
  }

  @Post(':id/publish')
  @HttpCode(200)
  @RequireLegal(...DRIVER_DOCUMENTS)
  @UseGuards(LegalGuard)
  publish(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycle.publish(u.id, id);
  }

  @Post(':id/archive')
  @HttpCode(200)
  archive(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycle.archive(u.id, id);
  }

  @Delete(':id')
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycle.remove(u.id, id);
  }

  @Get(':id/available-seats')
  @Header('Cache-Control', 'private, max-age=5')
  availableSeats(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.lifecycle.availableSeats(id, u.id);
  }

  /** Alias de l'évaluation par réservation : la réservation concernée est déduite du trajet. */
  @Post(':id/ratings')
  rate(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: CreateTripReviewDto) {
    return this.reviews.createForTrip(u.id, id, dto);
  }
}
