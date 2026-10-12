import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AdminUsersService } from './admin-users.service';
import { AuditService } from './audit.service';

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

@Injectable()
export class AdminModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly users: AdminUsersService,
  ) {}

  // ----------------------------------------------------------- signalements

  listReports(status?: 'OPEN' | 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED', take = 50, skip = 0) {
    return this.prisma.report.findMany({
      where: status ? { status } : undefined,
      orderBy: { createdAt: 'asc' },
      take: clamp(take, 1, 100),
      skip: Math.max(skip, 0),
      select: {
        id: true, reason: true, status: true, createdAt: true, tripId: true, messageId: true, bookingId: true,
        author: { select: { id: true, firstName: true } },
        target: { select: { id: true, firstName: true, status: true } },
      },
    });
  }

  async reportDetail(adminId: string, id: string) {
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: { author: { select: { id: true, firstName: true } }, target: { select: { id: true, firstName: true, status: true } } },
    });
    if (!report) throw new NotFoundException();
    const message = report.messageId ? await this.prisma.message.findUnique({ where: { id: report.messageId }, select: { id: true, body: true, senderId: true, createdAt: true } }) : null;
    const otherReports = report.targetId ? await this.prisma.report.count({ where: { targetId: report.targetId, id: { not: id } } }) : 0;
    await this.audit.record(adminId, 'REPORT_VIEWED', { type: 'Report', id });
    return { ...report, message, otherReportsAgainstTarget: otherReports };
  }

  async resolveReport(adminId: string, id: string, input: { status: 'IN_REVIEW' | 'RESOLVED' | 'DISMISSED'; resolution?: string; suspendTarget?: boolean }) {
    const report = await this.prisma.report.findUnique({ where: { id } });
    if (!report) throw new NotFoundException();
    if (input.status !== 'IN_REVIEW' && !input.resolution?.trim()) throw new BadRequestException('Une décision motivée est obligatoire');
    if (input.suspendTarget && !report.targetId) throw new BadRequestException('Ce signalement ne vise aucun utilisateur');

    let suspension: unknown = null;
    if (input.suspendTarget && report.targetId) {
      suspension = await this.users.setSuspended(adminId, report.targetId, true, `Signalement ${id} : ${input.resolution}`);
    }
    await this.prisma.report.update({
      where: { id },
      data: { status: input.status, resolution: input.resolution, handledBy: adminId, handledAt: new Date() },
    });
    await this.audit.record(adminId, `REPORT_${input.status}`, { type: 'Report', id }, { suspended: !!input.suspendTarget });
    return { id, status: input.status, suspension };
  }

  // --------------------------------------------------------------- urgences

  async listEmergencies(handled?: boolean) {
    return this.prisma.$queryRaw<unknown[]>(Prisma.sql`
      SELECT e.id, e."userId", e."tripId", e.note, e.handled, e."createdAt", e."handledAt",
             ST_Y(e.position::geometry) AS lat, ST_X(e.position::geometry) AS lng, -- NULL si la position était indisponible
             u."firstName", u.phone
      FROM "EmergencyEvent" e JOIN "User" u ON u.id = e."userId"
      ${handled === undefined ? Prisma.empty : Prisma.sql`WHERE e.handled = ${handled}`}
      ORDER BY e."createdAt" DESC LIMIT 100`);
  }

  async handleEmergency(adminId: string, id: string, note?: string) {
    const res = await this.prisma.emergencyEvent.updateMany({ where: { id, handled: false }, data: { handled: true, handledBy: adminId, handledAt: new Date(), note: note ?? undefined } });
    if (res.count !== 1) throw new NotFoundException();
    await this.audit.record(adminId, 'EMERGENCY_HANDLED', { type: 'EmergencyEvent', id }, { note: note ?? null });
    return { id, handled: true };
  }

  // -------------------------------------------------------- comportements

  listFlags(status?: 'OPEN' | 'DISMISSED' | 'ACTIONED') {
    return this.prisma.abuseFlag.findMany({ where: status ? { status } : undefined, orderBy: { createdAt: 'desc' }, take: 100 });
  }

  async resolveFlag(adminId: string, id: string, status: 'DISMISSED' | 'ACTIONED', note?: string) {
    const res = await this.prisma.abuseFlag.updateMany({ where: { id, status: 'OPEN' }, data: { status, resolvedBy: adminId, note } });
    if (res.count !== 1) throw new NotFoundException();
    await this.audit.record(adminId, `ABUSE_FLAG_${status}`, { type: 'AbuseFlag', id }, { note: note ?? null });
    return { id, status };
  }
}
