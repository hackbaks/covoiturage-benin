import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseEnumPipe, ParseUUIDPipe, Patch, Post, Query, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { TripStatus } from '@prisma/client';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { DRIVER_DOCUMENTS } from '../legal/legal.constants';
import { LegalGuard, RequireLegal } from '../legal/legal.guard';
import { RecurringTripsService } from './recurring-trips.service';
import { CreateRecurringTripDto, CreateTripDto, FareSuggestionDto, UpdateTripDto } from './trips.dto';
import { TripsService } from './trips.service';

@ApiTags('trips')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('trips')
export class TripsController {
  constructor(
    private readonly trips: TripsService,
    private readonly recurring: RecurringTripsService,
  ) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @RequireLegal(...DRIVER_DOCUMENTS)
  @UseGuards(LegalGuard)
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateTripDto) {
    return this.trips.create(u.id, dto);
  }

  /** Aide facultative : montant indicatif d'après la distance (le prix reste libre). Route statique avant « :id ». */
  @Post('fare-suggestion')
  @HttpCode(200)
  fareSuggestion(@Body() dto: FareSuggestionDto) {
    return this.trips.fareSuggestion(dto.origin, dto.destination);
  }

  @Get('mine')
  mine(@CurrentUser() u: AuthUser, @Query('status', new ParseEnumPipe(TripStatus, { optional: true })) status?: TripStatus) {
    return this.trips.mine(u.id, status);
  }

  // Les routes statiques « recurring » doivent précéder « :id ».
  @Post('recurring')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequireLegal(...DRIVER_DOCUMENTS)
  @UseGuards(LegalGuard)
  createRecurring(@CurrentUser() u: AuthUser, @Body() dto: CreateRecurringTripDto) {
    return this.recurring.create(u.id, dto);
  }

  @Get('recurring/mine')
  recurringMine(@CurrentUser() u: AuthUser) {
    return this.recurring.mine(u.id);
  }

  @Delete('recurring/:id')
  deactivateRecurring(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.recurring.deactivate(u.id, id);
  }

  @Get(':id')
  detail(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.trips.detail(id, u.id);
  }

  @Patch(':id')
  update(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateTripDto) {
    return this.trips.update(u.id, id, dto);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  cancel(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    // Les passagers acceptés reçoivent des propositions de remplacement avant tout remboursement (spécification 10).
    return this.trips.cancel(u.id, id, { search: true });
  }
}
