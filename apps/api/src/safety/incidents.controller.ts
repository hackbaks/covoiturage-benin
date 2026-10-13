import { BadRequestException, Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { IncidentsAdminService } from './incidents-admin.service';
import { CreateIncidentDto, IncidentListQueryDto, IncidentMessageDto, IncidentUploadUrlDto, ResolveIncidentDto, UpdateIncidentDto } from './incidents.dto';
import { IncidentsService } from './incidents.service';

/**
 * Incidents et réclamations (spécification 13). Lecture et échanges servent aux utilisateurs comme à l'équipe (la vue
 * dépend du rôle) ; la mise à jour et la résolution passent par `RolesGuard` (rôle et authentification récente).
 */
@ApiTags('incidents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('incidents')
export class IncidentsController {
  constructor(
    private readonly incidents: IncidentsService,
    private readonly admin: IncidentsAdminService,
  ) {}

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  create(@CurrentUser() u: AuthUser, @Body() dto: CreateIncidentDto) {
    return this.incidents.create(u.id, dto);
  }

  // Routes statiques avant « :id ».
  @Post('upload-url')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  uploadUrl(@CurrentUser() u: AuthUser, @Body() dto: IncidentUploadUrlDto) {
    return this.incidents.createUploadUrl(u.id, dto.contentType);
  }

  @Get()
  list(@CurrentUser() u: AuthUser, @Query() q: IncidentListQueryDto) {
    return this.incidents.list(u, q);
  }

  @Get(':id')
  get(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.incidents.get(u, id);
  }

  @Post(':id/message')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  message(@CurrentUser() u: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IncidentMessageDto) {
    const body = (dto.body ?? dto.message ?? '').trim();
    if (body.length < 2) throw new BadRequestException('Le message est obligatoire (2 caractères minimum)');
    return this.incidents.addMessage(u, id, body, dto.internal ?? false);
  }

  @Put(':id')
  @UseGuards(RolesGuard)
  @AdminRoles('SUPPORT', 'MODERATION', 'FINANCE')
  update(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateIncidentDto) {
    return this.admin.update(a, id, dto);
  }

  @Post(':id/resolve')
  @HttpCode(200)
  @UseGuards(RolesGuard)
  @AdminRoles('SUPPORT', 'MODERATION', 'FINANCE')
  resolve(@CurrentUser() a: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ResolveIncidentDto) {
    return this.admin.resolve(a, id, dto);
  }
}
