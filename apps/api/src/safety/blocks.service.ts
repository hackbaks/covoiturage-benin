import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class BlocksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Bloque un utilisateur. Les réservations à venir entre les deux personnes sont annulées et les places
   * libérées. La personne bloquée n'est pas prévenue du blocage : elle reçoit une annulation neutre.
   */
  async block(userId: string, targetId: string) {
    if (userId === targetId) throw new BadRequestException('Vous ne pouvez pas vous bloquer vous-même');
    const target = await this.prisma.user.findUnique({ where: { id: targetId }, select: { id: true } });
    if (!target) throw new NotFoundException();

    const open = await this.prisma.booking.findMany({
      where: {
        status: { in: ['PENDING', 'ACCEPTED'] },
        trip: { status: 'SCHEDULED' },
        OR: [
          { passengerId: userId, trip: { driverId: targetId } },
          { passengerId: targetId, trip: { driverId: userId } },
        ],
      },
      select: { id: true, status: true, seats: true, tripId: true },
    });

    await this.prisma.$transaction(async (tx) => {
      await tx.block.upsert({
        where: { blockerId_blockedId: { blockerId: userId, blockedId: targetId } },
        update: {},
        create: { blockerId: userId, blockedId: targetId },
      });
      for (const b of open) {
        const res = await tx.booking.updateMany({
          where: { id: b.id, status: b.status },
          data: { status: 'CANCELLED', cancelledBy: 'SYSTEM', decidedAt: new Date() },
        });
        if (res.count !== 1) continue; // déjà modifiée entre-temps
        if (b.status === 'ACCEPTED') {
          await tx.$executeRaw(Prisma.sql`
            UPDATE "Trip" SET "seatsAvailable" = LEAST("seatsAvailable" + ${b.seats}, "seatsTotal"), "updatedAt" = now()
            WHERE id = ${b.tripId}`);
        }
        await tx.bookingEvent.create({ data: { bookingId: b.id, type: 'CANCELLED_BY_BLOCK', actorId: userId } });
      }
    });

    // Seule la personne bloquée est prévenue, et de façon neutre (annulation par le système).
    for (const b of open) {
      await this.notifications.enqueue(targetId, 'BOOKING_CANCELLED', { bookingId: b.id, tripId: b.tripId, by: 'SYSTEM' }, `booking-cancelled:${b.id}:SYSTEM`);
    }
    return { blocked: true, cancelledBookings: open.length };
  }

  async unblock(userId: string, targetId: string) {
    await this.prisma.block.deleteMany({ where: { blockerId: userId, blockedId: targetId } });
    return { blocked: false };
  }

  list(userId: string) {
    return this.prisma.block.findMany({
      where: { blockerId: userId },
      orderBy: { createdAt: 'desc' },
      select: { blockedId: true, createdAt: true, blocked: { select: { firstName: true } } },
    });
  }
}
