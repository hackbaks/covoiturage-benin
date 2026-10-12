import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BlocksService } from './blocks.service';
import { EmergencyService } from './emergency.service';
import { ReportsService } from './reports.service';
import { BlockDto, CreateReportDto, EmergencyDto, PositionDto, ShareTripDto } from './safety.dto';
import { ShareService } from './share.service';

@ApiTags('safety')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class SafetyController {
  constructor(
    private readonly reports: ReportsService,
    private readonly blocks: BlocksService,
    private readonly emergency: EmergencyService,
    private readonly shares: ShareService,
  ) {}

  @Post('reports')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  report(@CurrentUser() u: AuthUser, @Body() dto: CreateReportDto) {
    return this.reports.create(u.id, dto);
  }

  @Get('reports/mine')
  myReports(@CurrentUser() u: AuthUser) {
    return this.reports.mine(u.id);
  }

  @Get('blocks')
  listBlocks(@CurrentUser() u: AuthUser) {
    return this.blocks.list(u.id);
  }

  @Post('blocks')
  @HttpCode(200)
  block(@CurrentUser() u: AuthUser, @Body() dto: BlockDto) {
    return this.blocks.block(u.id, dto.userId);
  }

  @Delete('blocks/:userId')
  unblock(@CurrentUser() u: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.blocks.unblock(u.id, userId);
  }

  @Post('emergency')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  sos(@CurrentUser() u: AuthUser, @Body() dto: EmergencyDto) {
    return this.emergency.trigger(u.id, dto);
  }

  @Post('trips/:tripId/share')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  share(@CurrentUser() u: AuthUser, @Param('tripId', ParseUUIDPipe) tripId: string, @Body() dto: ShareTripDto) {
    return this.shares.create(u.id, tripId, dto.label);
  }

  @Get('trips/:tripId/shares')
  listShares(@CurrentUser() u: AuthUser, @Param('tripId', ParseUUIDPipe) tripId: string) {
    return this.shares.list(u.id, tripId);
  }

  @Delete('trips/:tripId/shares/:shareId')
  revokeShare(@CurrentUser() u: AuthUser, @Param('tripId', ParseUUIDPipe) tripId: string, @Param('shareId', ParseUUIDPipe) shareId: string) {
    return this.shares.revoke(u.id, tripId, shareId);
  }

  @Post('trips/:tripId/position')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  position(@CurrentUser() u: AuthUser, @Param('tripId', ParseUUIDPipe) tripId: string, @Body() dto: PositionDto) {
    return this.shares.updatePosition(u.id, tripId, dto.lat, dto.lng);
  }
}

/** Page de suivi ouverte par un proche : aucun compte, accès uniquement par le jeton du lien. */
@ApiTags('safety')
@Controller('shared')
export class SharedTripController {
  constructor(private readonly shares: ShareService) {}

  @Get(':token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  // Position en direct : ne doit jamais être conservée par un navigateur ou un intermédiaire.
  @Header('Cache-Control', 'no-store')
  view(@Param('token') token: string) {
    return this.shares.view(token.slice(0, 64));
  }
}
