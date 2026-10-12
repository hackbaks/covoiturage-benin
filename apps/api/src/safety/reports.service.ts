import { BadRequestException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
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

    let targetId = dto.targetId;
    let tripId = dto.tripId;

    if (dto.bookingId) {
      const booking = await this.prisma.booking.findUnique({ where: { id: dto.bookingId }, include: { trip: { select: { id: true, driverId: true } } } });
      if (!booking || (booking.passengerId !== userId && booking.trip.driverId !== userId)) throw new NotFoundException();
      tripId = booking.trip.id;
      targetId ??= booking.passengerId === userId ? booking.trip.driverId : booking.passengerId;
    } else if (dto.tripId) {
      const trip = await this.prisma.trip.findUnique({ where: { id: dto.tripId }, select: { driverId: true } });
      if (!trip) throw new NotFoundException();
      if (trip.driverId !== userId) {
        // Un passager ne peut signaler que les trajets où il a une réservation.
        const involved = await this.prisma.booking.count({ where: { tripId: dto.tripId, passengerId: userId } });
        if (!involved) throw new NotFoundException();
      }
      targetId ??= trip.driverId === userId ? undefined : trip.driverId;
    }
    if (targetId === userId) throw new BadRequestException('Vous ne pouvez pas vous signaler vous-même');
    if (targetId) {
      const exists = await this.prisma.user.count({ where: { id: targetId } });
      if (!exists) throw new NotFoundException();
    }

    const report = await this.prisma.report.create({
      data: { authorId: userId, targetId, tripId, bookingId: dto.bookingId, reason: dto.reason, details: dto.details },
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
