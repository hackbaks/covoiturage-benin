import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

export interface ReportContextInput {
  targetId?: string;
  tripId?: string;
  bookingId?: string;
}

export interface ReportContext {
  targetId?: string;
  tripId?: string;
  bookingId?: string;
}

/**
 * Vérifie que l'auteur a pris part à ce qu'il signale et en déduit la personne visée et le trajet.
 * Impossible de cibler un inconnu via un trajet ou une réservation auxquels on est étranger.
 */
export async function resolveReportContext(prisma: PrismaService, userId: string, input: ReportContextInput): Promise<ReportContext> {
  let targetId = input.targetId;
  let tripId = input.tripId;

  if (input.bookingId) {
    const booking = await prisma.booking.findUnique({ where: { id: input.bookingId }, include: { trip: { select: { id: true, driverId: true } } } });
    if (!booking || (booking.passengerId !== userId && booking.trip.driverId !== userId)) throw new NotFoundException();
    tripId = booking.trip.id;
    targetId ??= booking.passengerId === userId ? booking.trip.driverId : booking.passengerId;
  } else if (input.tripId) {
    const trip = await prisma.trip.findUnique({ where: { id: input.tripId }, select: { driverId: true } });
    if (!trip) throw new NotFoundException();
    if (trip.driverId !== userId) {
      // Un passager ne peut signaler que les trajets où il a une réservation.
      const involved = await prisma.booking.count({ where: { tripId: input.tripId, passengerId: userId } });
      if (!involved) throw new NotFoundException();
    }
    targetId ??= trip.driverId === userId ? undefined : trip.driverId;
  }
  if (targetId === userId) throw new BadRequestException('Vous ne pouvez pas vous signaler vous-même');
  if (targetId) {
    const exists = await prisma.user.count({ where: { id: targetId } });
    if (!exists) throw new NotFoundException();
  }
  return { targetId, tripId, bookingId: input.bookingId };
}
