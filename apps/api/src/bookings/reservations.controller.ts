import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { BookingStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsDate, IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BookingChangesService } from './booking-changes.service';
import { BookingHistoryService, MAX_HISTORY_PAGE } from './booking-history.service';
import { ModifyBookingDto } from './bookings.dto';
import { BookingsService } from './bookings.service';

export class ReservationHistoryQueryDto {
  @IsOptional() @IsEnum(BookingStatus) status?: BookingStatus;
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(MAX_HISTORY_PAGE) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

/** Alias REST « reservations » des routes « bookings » (les anciennes routes restent disponibles). */
@ApiTags('reservations')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('reservations')
export class ReservationsController {
  constructor(
    private readonly bookings: BookingsService,
    private readonly changes: BookingChangesService,
    private readonly history: BookingHistoryService,
  ) {}

  @Get()
  list(@CurrentUser() u: AuthUser) {
    return this.bookings.mine(u.id);
  }

  // Route statique avant « :id ».
  @Get('history')
  historyOf(@CurrentUser() u: AuthUser, @Query() q: ReservationHistoryQueryDto) {
    return this.history.history(u.id, q);
  }

  @Get(':id')
  detail(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.history.detail(u.id, id);
  }

  @Put(':id')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  modify(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ModifyBookingDto, @Headers('idempotency-key') key?: string) {
    // Le complément n'est prélevé que si le passager le consent : moyen de paiement ET clé d'idempotence neuve.
    const consent = dto.topUp && key ? { key, method: dto.topUp.method, phone: dto.topUp.phone } : undefined;
    return this.changes.changeSeats(u.id, id, dto.seats, new Date(), consent);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  cancel(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.cancel(u.id, id);
  }
}
