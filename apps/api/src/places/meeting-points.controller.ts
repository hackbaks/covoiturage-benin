import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuthUser, CurrentUser, JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AdminRoles, RolesGuard } from '../auth/roles.guard';
import { AuditService } from '../admin/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { CreateMeetingPointDto, NearbyQuery } from '../trips/trips.dto';

/** Points de rendez-vous publics ou approuvés : évitent d'exposer l'adresse exacte d'un domicile. */
@ApiTags('places')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class MeetingPointsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('meeting-points')
  nearby(@Query() q: NearbyQuery) {
    const radius = q.radiusM ?? 3000;
    return this.prisma.$queryRaw(Prisma.sql`
      SELECT id, name, zone, ST_Y(point::geometry) AS lat, ST_X(point::geometry) AS lng,
             ST_Distance(point, ST_SetSRID(ST_MakePoint(${q.lng}::float8, ${q.lat}::float8), 4326)::geography) AS "distanceM"
      FROM "MeetingPoint"
      WHERE approved AND ST_DWithin(point, ST_SetSRID(ST_MakePoint(${q.lng}::float8, ${q.lat}::float8), 4326)::geography, ${radius}::float8)
      ORDER BY "distanceM" LIMIT 30`);
  }

  @Post('admin/meeting-points')
  @HttpCode(201)
  @UseGuards(RolesGuard)
  @AdminRoles('MODERATION')
  async create(@CurrentUser() admin: AuthUser, @Body() dto: CreateMeetingPointDto) {
    const id = randomUUID();
    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO "MeetingPoint" ("id","name","zone","point","approved")
      VALUES (${id}, ${dto.name}, ${dto.zone},
              ST_SetSRID(ST_MakePoint(${dto.location.lng}::float8, ${dto.location.lat}::float8), 4326)::geography, true)`);
    await this.audit.record(admin.id, 'MEETING_POINT_CREATED', { type: 'MeetingPoint', id });
    return { id };
  }
}
