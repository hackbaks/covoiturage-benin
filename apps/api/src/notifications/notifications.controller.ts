import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDate, IsEmail, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, MinLength, ValidateIf,
} from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { CenterFilter, MAX_CENTER_PAGE, NotificationCenterService } from './notification-center.service';
import { MAX_ADMIN_RECIPIENTS, NotificationsAdminService } from './notifications-admin.service';

export class NotificationsQueryDto {
  @IsOptional() @IsIn(['all', 'unread', 'read', 'archived']) filter?: CenterFilter;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(MAX_CENTER_PAGE) take?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) skip?: number;
}

export class PreferencesDto {
  @IsOptional() @IsBoolean() allowPush?: boolean;
  @IsOptional() @IsBoolean() allowSms?: boolean;
  @IsOptional() @IsBoolean() allowEmail?: boolean;
  @IsOptional() @IsArray() @ArrayMaxSize(50) @IsString({ each: true }) mutedTypes?: string[];
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(23) quietStartHour?: number | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsInt() @Min(0) @Max(23) quietEndHour?: number | null;
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsEmail() @MaxLength(120) email?: string | null;
}

export class ConfirmEmailDto {
  @IsString() @Matches(/^\d{6}$/, { message: 'Code à 6 chiffres' }) code: string;
}

export class SendNotificationDto {
  @IsOptional() @IsArray() @ArrayMinSize(1) @ArrayMaxSize(MAX_ADMIN_RECIPIENTS) @IsUUID('all', { each: true }) userIds?: string[];
  /** Destinataire unique (forme utilisée par le back-office) : équivalent de `userIds: [userId]`. */
  @IsOptional() @IsUUID('all') userId?: string;
  /** Canal souhaité : SMS ou EMAIL en plus du centre de notifications ; IN_APP et PUSH suivent le parcours habituel. */
  @IsOptional() @IsIn(['IN_APP', 'PUSH', 'SMS', 'EMAIL']) channel?: string;
  @IsString() @MinLength(3) @MaxLength(80) title: string;
  @IsString() @MinLength(3) @MaxLength(300) body: string;
}

export class StatsQueryDto {
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
}

/** Centre de notifications et préférences de l'utilisateur connecté. Routes statiques avant « :id ». */
@ApiTags('notifications')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('notifications')
export class NotificationsController {
  constructor(private readonly center: NotificationCenterService) {}

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: NotificationsQueryDto) {
    return this.center.list(u.id, q);
  }

  @Get('preferences')
  preferences(@CurrentUser() u: AuthUser) {
    return this.center.preferences(u.id);
  }

  @Put('preferences')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  updatePreferences(@CurrentUser() u: AuthUser, @Body() dto: PreferencesDto) {
    return this.center.updatePreferences(u.id, dto);
  }

  /** Envoie un code de confirmation à l'adresse e-mail enregistrée (requis avant d'activer le canal e-mail). */
  @Post('preferences/email/code')
  @HttpCode(200)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  requestEmailCode(@CurrentUser() u: AuthUser) {
    return this.center.requestEmailCode(u.id);
  }

  @Post('preferences/email/confirm')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  confirmEmail(@CurrentUser() u: AuthUser, @Body() dto: ConfirmEmailDto) {
    return this.center.confirmEmail(u.id, dto.code);
  }

  @Post('read-all')
  @HttpCode(200)
  readAll(@CurrentUser() u: AuthUser) {
    return this.center.readAll(u.id);
  }

  @Post(':id/read')
  @HttpCode(200)
  read(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.center.markRead(u.id, id);
  }

  @Post(':id/unread')
  @HttpCode(200)
  unread(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.center.markUnread(u.id, id);
  }

  @Post(':id/archive')
  @HttpCode(200)
  archive(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.center.archive(u.id, id);
  }

  @Delete(':id')
  remove(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.center.remove(u.id, id);
  }
}

/** Envoi ciblé par l'équipe et statistiques (SUPER_ADMIN, SUPPORT). */
@ApiTags('notifications-admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@AdminRoles('SUPPORT')
@Controller()
export class NotificationsAdminController {
  constructor(private readonly admin: NotificationsAdminService) {}

  @Post('notifications/send')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  send(@CurrentUser() a: AuthUser, @Body() dto: SendNotificationDto) {
    const userIds = dto.userIds ?? (dto.userId ? [dto.userId] : []);
    return this.admin.send(a.id, { userIds, title: dto.title, body: dto.body, channel: dto.channel });
  }

  @Get('admin/notifications/stats')
  stats(@Query() q: StatsQueryDto) {
    return this.admin.stats(q);
  }
}
