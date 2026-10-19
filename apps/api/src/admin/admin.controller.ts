import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseBoolPipe, ParseEnumPipe, ParseUUIDPipe, Post, Put, Query, Req, Res, UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AbuseStatus, AdminRoleType, TripStatus, UserStatus } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsBoolean, IsDate, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';
import type { Response } from 'express';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { ReportsQuery, StatsQuery } from '../common/query.dto';
import { AdminInsightsService } from './admin-insights.service';
import { AdminModerationService } from './admin-moderation.service';
import { AdminSettingsService } from './admin-settings.service';
import { AdminUsersService } from './admin-users.service';

class SuspensionDto {
  @IsBoolean() suspended: boolean;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
class ResolveReportDto {
  @IsIn(['IN_REVIEW', 'RESOLVED', 'DISMISSED']) status: 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED';
  @IsOptional() @IsString() @MaxLength(1000) resolution?: string;
  @IsOptional() @IsBoolean() suspendTarget?: boolean;
}
class NoteDto {
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class ResolveFlagDto extends NoteDto {
  @IsIn(['DISMISSED', 'ACTIONED']) status: 'DISMISSED' | 'ACTIONED';
}
class ReasonDto {
  @IsString() @MaxLength(500) reason: string;
}
class GrantRoleDto {
  @IsUUID() userId: string;
  @IsEnum(AdminRoleType) role: AdminRoleType;
}
class AuditQuery {
  @IsOptional() @IsUUID() actorId?: string;
  @IsOptional() @IsString() @MaxLength(60) action?: string;
  @IsOptional() @Type(() => Date) @IsDate() before?: Date;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) take?: number;
}
class TripsQuery {
  @IsOptional() @IsEnum(TripStatus) status?: TripStatus;
  @IsOptional() @IsUUID() driverId?: string;
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000) skip?: number;
}
class UsersQuery {
  @IsOptional() @IsString() @MaxLength(60) search?: string;
  @IsOptional() @IsEnum(UserStatus) status?: UserStatus;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(100) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100_000) skip?: number;
}

const SUPPORT_STAFF: AdminRoleType[] = ['SUPPORT', 'MODERATION', 'VERIFICATION'];

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly users: AdminUsersService,
    private readonly moderation: AdminModerationService,
    private readonly insights: AdminInsightsService,
    private readonly settings: AdminSettingsService,
  ) {}

  // ----- Identité (tout administrateur) -----
  @Get('me')
  me(@CurrentUser() a: AuthUser) {
    return this.users.currentAdmin(a.id);
  }

  // ----- Tableau de bord (tout administrateur) -----
  @Get('stats')
  stats(@Query() q: StatsQuery) {
    return this.insights.stats(q.days ?? 30);
  }

  // ----- Utilisateurs -----
  @Get('users')
  @AdminRoles(...SUPPORT_STAFF)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  listUsers(@CurrentUser() a: AuthUser, @Req() req: { adminRole?: string }, @Query() q: UsersQuery) {
    return this.users.list(q, { adminId: a.id, role: req.adminRole ?? '' });
  }

  @Get('users/:id')
  @AdminRoles(...SUPPORT_STAFF)
  user(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.users.detail(a.id, id);
  }

  /** Numéro complet d'une personne : motif obligatoire, révélation journalisée. */
  @Post('users/:id/reveal-phone')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @AdminRoles('SUPPORT')
  revealPhone(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.users.revealPhone(a.id, id, dto.reason);
  }

  @Post('users/:id/suspension')
  @HttpCode(200)
  @AdminRoles('MODERATION')
  suspend(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SuspensionDto) {
    return this.users.setSuspended(a.id, id, dto.suspended, dto.reason);
  }

  // ----- Signalements, urgences, comportements -----
  @Get('reports')
  @AdminRoles('MODERATION', 'SUPPORT')
  reports(@Query() q: ReportsQuery) {
    return this.moderation.listReports(q.status, q.take ?? 50, q.skip ?? 0);
  }

  @Get('reports/:id')
  @AdminRoles('MODERATION', 'SUPPORT')
  report(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.moderation.reportDetail(a.id, id);
  }

  @Post('reports/:id/resolve')
  @HttpCode(200)
  @AdminRoles('MODERATION')
  resolveReport(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveReportDto) {
    return this.moderation.resolveReport(a.id, id, dto);
  }

  @Get('emergencies')
  @AdminRoles('SUPPORT', 'MODERATION')
  emergencies(@Query('handled', new ParseBoolPipe({ optional: true })) handled?: boolean) {
    return this.moderation.listEmergencies(handled);
  }

  @Post('emergencies/:id/handle')
  @HttpCode(200)
  @AdminRoles('SUPPORT', 'MODERATION')
  handleEmergency(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: NoteDto) {
    return this.moderation.handleEmergency(a.id, id, dto.note);
  }

  @Get('abuse-flags')
  @AdminRoles('MODERATION')
  flags(@Query('status', new ParseEnumPipe(AbuseStatus, { optional: true })) status?: AbuseStatus) {
    return this.moderation.listFlags(status);
  }

  @Post('abuse-flags/:id/resolve')
  @HttpCode(200)
  @AdminRoles('MODERATION')
  resolveFlag(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveFlagDto) {
    return this.moderation.resolveFlag(a.id, id, dto.status, dto.note);
  }

  // ----- Trajets -----
  @Get('trips')
  @AdminRoles('SUPPORT', 'MODERATION', 'FINANCE')
  trips(@Query() q: TripsQuery) {
    return this.insights.listTrips(q);
  }

  @Get('trips/:id')
  @AdminRoles('SUPPORT', 'MODERATION')
  trip(@Param('id', ParseUUIDPipe) id: string) {
    return this.insights.tripDetail(id);
  }

  @Post('trips/:id/cancel')
  @HttpCode(200)
  @AdminRoles('SUPPORT', 'MODERATION')
  cancelTrip(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReasonDto) {
    return this.insights.cancelTrip(a.id, id, dto.reason);
  }

  // ----- Exports (CSV) -----
  // Les téléphones (données personnelles) ne sont exportables que par le support et le super-administrateur ;
  // la finance n'accède qu'aux trajets et réservations (identifiants, jamais de coordonnées).
  @Get('export/users.csv')
  @AdminRoles('SUPPORT')
  @Throttle({ default: { limit: 3, ttl: 3_600_000 } })
  exportUsers(@CurrentUser() a: AuthUser, @Res({ passthrough: true }) res: Response) {
    return this.csv('users', a, res);
  }

  @Get('export/trips.csv')
  @AdminRoles('SUPPORT', 'FINANCE')
  exportTrips(@CurrentUser() a: AuthUser, @Res({ passthrough: true }) res: Response) {
    return this.csv('trips', a, res);
  }

  @Get('export/bookings.csv')
  @AdminRoles('SUPPORT', 'FINANCE')
  exportBookings(@CurrentUser() a: AuthUser, @Res({ passthrough: true }) res: Response) {
    return this.csv('bookings', a, res);
  }

  private csv(kind: 'users' | 'trips' | 'bookings', a: AuthUser, res: Response) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${kind}-${new Date().toISOString().slice(0, 10)}.csv"`);
    return this.insights.exportCsv(a.id, kind);
  }

  // ----- Journal, paramètres, rôles (super-administrateur) -----
  @Get('audit-logs')
  @AdminRoles()
  audit(@Query() q: AuditQuery) {
    return this.insights.auditLogs(q);
  }

  @Get('settings')
  @AdminRoles()
  allSettings() {
    return this.settings.all();
  }

  @Put('settings/:key')
  @AdminRoles()
  setSetting(@CurrentUser() a: AuthUser, @Param('key') key: string, @Body() body: { value: unknown; reason?: string }) {
    return this.settings.set(a.id, key, body?.value, body?.reason);
  }

  @Get('roles')
  @AdminRoles()
  roles() {
    return this.settings.roles();
  }

  @Post('roles')
  @HttpCode(200)
  @AdminRoles()
  grant(@CurrentUser() a: AuthUser, @Body() dto: GrantRoleDto) {
    return this.settings.grant(a.id, dto.userId, dto.role);
  }

  @Delete('roles/:userId')
  @AdminRoles()
  revoke(@CurrentUser() a: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.settings.revoke(a.id, userId);
  }
}
