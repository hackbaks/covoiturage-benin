import { Body, Controller, Get, Headers, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength, ValidateNested } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { TopUpDto } from '../bookings/bookings.dto';
import { TripsService } from '../trips/trips.service';
import { ReplacementTransferService } from './replacement-transfer.service';
import { ReplacementService } from './replacement.service';

export class TransferDto {
  @IsUUID() offerId: string;
  /** Consentement à un complément : seulement si le trajet choisi est plus cher (avec l'en-tête Idempotency-Key). */
  @IsOptional() @ValidateNested() @Type(() => TopUpDto) topUp?: TopUpDto;
}

export class UnavailableDto {
  @IsOptional() @IsString() @MaxLength(200) note?: string;
}

export class AdminReplacementsQuery {
  @IsOptional() @IsIn(['SEARCHING', 'OFFERED', 'TRANSFERRED', 'REFUNDED']) status?: string;
  @IsOptional() @Type(() => Number) take?: number;
  @IsOptional() @Type(() => Number) skip?: number;
}

/** Remplacement automatique : annulation avec recherche (conducteur), propositions et transfert (passager). */
@ApiTags('replacement')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class ReplacementController {
  constructor(
    private readonly replacement: ReplacementService,
    private readonly transfers: ReplacementTransferService,
    private readonly trips: TripsService,
  ) {}

  @Post('trips/:id/cancel-with-search')
  @HttpCode(200)
  cancelWithSearch(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.trips.cancel(u.id, id, { search: true, reason: 'DRIVER_CANCELLED' });
  }

  /** Le conducteur déclare son trajet indisponible (panne, maladie) : mêmes effets qu'une annulation avec recherche. */
  @Post('trips/:id/unavailable')
  @HttpCode(200)
  unavailable(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() _dto: UnavailableDto) { // eslint-disable-line @typescript-eslint/no-unused-vars -- DTO validé, corps ignoré
    return this.trips.cancel(u.id, id, { search: true, reason: 'DRIVER_UNAVAILABLE' });
  }

  @Get('trips/search-alternatives/:bookingId')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  alternatives(@CurrentUser() u: AuthUser, @Param('bookingId', ParseUUIDPipe) bookingId: string) {
    return this.replacement.alternatives(u.id, bookingId);
  }

  @Post('reservations/:id/transfer')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  transfer(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: TransferDto, @Headers('idempotency-key') key?: string) {
    // Le complément n'est prélevé que si le passager le consent : moyen de paiement ET clé d'idempotence neuve.
    const consent = dto.topUp && key ? { key, method: dto.topUp.method, phone: dto.topUp.phone } : undefined;
    return this.transfers.transfer(u.id, id, dto.offerId, consent);
  }

  @Post('reservations/:id/offers/:offerId/decline')
  @HttpCode(200)
  decline(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Param('offerId', ParseUUIDPipe) offerId: string) {
    return this.replacement.decline(u.id, id, offerId);
  }

  @Post('reservations/:id/replacement-refund')
  @HttpCode(200)
  refund(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.replacement.requestRefund(u.id, id);
  }
}

/** Suivi des annulations avec remplacement (support, modération, finance). */
@ApiTags('replacement-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@AdminRoles('SUPPORT', 'MODERATION', 'FINANCE')
@Controller('admin/replacements')
export class ReplacementAdminController {
  constructor(private readonly replacement: ReplacementService) {}

  @Get()
  list(@Query() q: AdminReplacementsQuery) {
    return this.replacement.adminList(q);
  }
}
