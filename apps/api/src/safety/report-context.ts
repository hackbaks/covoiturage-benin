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

/** Message unique pour toute personne visée incohérente : une personne inconnue et une personne étrangère sont indiscernables. */
const INCONSISTENT_TARGET = 'La personne visée ne correspond pas à cette réservation, ce trajet ou vos échanges';

/**
 * Vérifie que l'auteur a pris part à ce qu'il signale et en déduit la personne visée et le trajet.
 * La personne visée fournie par le client ne sert qu'à PRÉCISER : elle doit être la contrepartie de la réservation ou du
 * trajet (ou, seule, quelqu'un avec qui l'auteur a une réservation en commun), sinon 400 identique que le compte existe ou non.
 * Impossible de cibler un inconnu, ni de sonder l'existence d'un compte.
 */
export async function resolveReportContext(prisma: PrismaService, userId: string, input: ReportContextInput): Promise<ReportContext> {
  if (input.targetId === userId) throw new BadRequestException('Vous ne pouvez pas vous signaler vous-même');
  let targetId: string | undefined;
  let tripId = input.tripId;

  if (input.bookingId) {
    const booking = await prisma.booking.findUnique({ where: { id: input.bookingId }, include: { trip: { select: { id: true, driverId: true } } } });
    if (!booking || (booking.passengerId !== userId && booking.trip.driverId !== userId)) throw new NotFoundException();
    if (input.tripId && input.tripId !== booking.trip.id) throw new BadRequestException(INCONSISTENT_TARGET);
    tripId = booking.trip.id;
    targetId = booking.passengerId === userId ? booking.trip.driverId : booking.passengerId;
    if (input.targetId && input.targetId !== targetId) throw new BadRequestException(INCONSISTENT_TARGET);
  } else if (input.tripId) {
    const trip = await prisma.trip.findUnique({ where: { id: input.tripId }, select: { driverId: true } });
    if (!trip) throw new NotFoundException();
    if (trip.driverId === userId) {
      // Le conducteur ne peut viser qu'un passager de son trajet.
      if (input.targetId) {
        const passenger = await prisma.booking.count({ where: { tripId: input.tripId, passengerId: input.targetId } });
        if (!passenger) throw new BadRequestException(INCONSISTENT_TARGET);
        targetId = input.targetId;
      }
    } else {
      // Un passager ne peut signaler que les trajets où il a une réservation, et viser que le conducteur.
      const involved = await prisma.booking.count({ where: { tripId: input.tripId, passengerId: userId } });
      if (!involved) throw new NotFoundException();
      targetId = trip.driverId;
      if (input.targetId && input.targetId !== targetId) throw new BadRequestException(INCONSISTENT_TARGET);
    }
  } else if (input.targetId) {
    const shared = await prisma.booking.count({
      where: {
        OR: [
          { passengerId: userId, trip: { driverId: input.targetId } },
          { passengerId: input.targetId, trip: { driverId: userId } },
        ],
      },
    });
    if (!shared) throw new BadRequestException(INCONSISTENT_TARGET);
    targetId = input.targetId;
  }
  return { targetId, tripId, bookingId: input.bookingId };
}
