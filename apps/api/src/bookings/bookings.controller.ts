import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MEMBER_DOCUMENTS } from '../legal/legal.constants';
import { LegalGuard, RequireLegal } from '../legal/legal.guard';
import { CreateBookingDto, RejectBookingDto } from './bookings.dto';
import { BookingsService } from './bookings.service';

@ApiTags('bookings')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}

  @Post('bookings')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @RequireLegal(...MEMBER_DOCUMENTS)
  @UseGuards(LegalGuard)
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateBookingDto) {
    return this.bookings.create(u.id, dto);
  }

  @Get('bookings/mine')
  mine(@CurrentUser() u: AuthUser) {
    return this.bookings.mine(u.id);
  }

  @Get('trips/:tripId/bookings')
  forTrip(@CurrentUser() u: AuthUser, @Param('tripId', ParseUUIDPipe) tripId: string) {
    return this.bookings.forTrip(u.id, tripId);
  }

  @Post('bookings/:id/accept')
  @HttpCode(200)
  accept(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.accept(u.id, id);
  }

  @Post('bookings/:id/reject')
  @HttpCode(200)
  reject(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: RejectBookingDto) {
    return this.bookings.reject(u.id, id, dto.reason);
  }

  @Post('bookings/:id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.cancel(u.id, id);
  }

  @Post('bookings/:id/no-show')
  @HttpCode(200)
  noShow(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.bookings.markNoShow(u.id, id);
  }

  @Post('trips/:tripId/start')
  @HttpCode(200)
  start(@CurrentUser() u: AuthUser, @Param('tripId', ParseUUIDPipe) tripId: string) {
    return this.bookings.startTrip(u.id, tripId);
  }

  @Post('trips/:tripId/complete')
  @HttpCode(200)
  complete(@CurrentUser() u: AuthUser, @Param('tripId', ParseUUIDPipe) tripId: string) {
    return this.bookings.completeTrip(u.id, tripId);
  }
}
