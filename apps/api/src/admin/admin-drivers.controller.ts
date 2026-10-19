import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { DriversQuery } from '../common/query.dto';
import { ReviewDriverDto } from '../drivers/drivers.dto';
import { AdminDriversService } from './admin-drivers.service';

class SuspendDto {
  @IsBoolean() suspended: boolean;
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

@ApiTags('admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@AdminRoles('VERIFICATION', 'MODERATION')
@Controller('admin/drivers')
export class AdminDriversController {
  constructor(private readonly service: AdminDriversService) {}

  @Get()
  list(@Query() q: DriversQuery) {
    return this.service.list(q.status, q.take ?? 50, q.skip ?? 0);
  }

  @Get(':id')
  detail(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.service.detail(admin.id, id);
  }

  /** Lien de lecture d'une pièce : réservé à la vérification, journalisé avant remise, 60 s. */
  @Get(':id/documents/:docId/url')
  @AdminRoles('VERIFICATION')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  documentUrl(
    @CurrentUser() admin: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('docId', ParseUUIDPipe) docId: string,
  ) {
    return this.service.documentUrl(admin.id, id, docId);
  }

  @Post(':id/review')
  @HttpCode(200)
  @AdminRoles('VERIFICATION')
  review(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ReviewDriverDto) {
    return this.service.review(admin.id, id, dto);
  }

  @Post(':id/suspension')
  @HttpCode(200)
  suspend(@CurrentUser() admin: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: SuspendDto) {
    return this.service.setSuspended(admin.id, id, dto.suspended, dto.reason);
  }
}
