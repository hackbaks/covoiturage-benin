import { BadRequestException, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { resolveReportContext } from './report-context';
import { CreateReportDto } from './safety.dto';

const MAX_REPORTS_PER_DAY = 10;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Signalement d'un utilisateur, d'un trajet ou d'une réservation. L'auteur doit avoir pris part à ce
   * qu'il signale (impossible de cibler un inconnu via un trajet ou une réservation auxquels on est étranger).
   */
  async create(userId: string, dto: CreateReportDto, now = new Date()) {
    if (!dto.targetId && !dto.tripId && !dto.bookingId) throw new BadRequestException('Indiquez la personne, le trajet ou la réservation concernés');

    const recent = await this.prisma.report.count({ where: { authorId: userId, createdAt: { gte: new Date(now.getTime() - 86_400_000) } } });
    if (recent >= MAX_REPORTS_PER_DAY) throw new HttpException('Trop de signalements aujourd’hui', HttpStatus.TOO_MANY_REQUESTS);

    const ctx = await resolveReportContext(this.prisma, userId, dto);

    const report = await this.prisma.report.create({
      data: { authorId: userId, targetId: ctx.targetId, tripId: ctx.tripId, bookingId: ctx.bookingId, reason: dto.reason, details: dto.details },
      select: { id: true, status: true, createdAt: true },
    });
    return report;
  }

  mine(userId: string) {
    return this.prisma.report.findMany({
      where: { authorId: userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      select: { id: true, reason: true, status: true, createdAt: true, resolution: true },
    });
  }
}
