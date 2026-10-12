import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { canRequest, canTransition, isLateCancellation, responseDeadline } from './booking-rules';
import { CreateBookingDto } from './bookings.dto';

const UTC_NOW = Prisma.sql`(now() AT TIME ZONE 'UTC')`;

@Injectable()
export class BookingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  // ---------------------------------------------------------------- demande

  async create(userId: string, dto: CreateBookingDto, now = new Date()) {
    const seats = dto.seats ?? 1;
    const trip = await this.prisma.trip.findUnique({
      where: { id: dto.tripId },
      include: { driver: { select: { user: { select: { preferences: { select: { autoAccept: true } } } } } } },
    });
    if (!trip) throw new NotFoundException('Trajet introuvable');
    if (trip.status !== 'SCHEDULED') throw new ConflictException("Ce trajet n'est plus ouvert aux réservations");
    if (trip.driverId === userId) throw new BadRequestException('Vous ne pouvez pas réserver votre propre trajet');
    if (!canRequest(now, trip.departureAt)) throw new BadRequestException('Le départ est trop proche pour réserver');
    if (seats > trip.seatsAvailable) throw new ConflictException('Pas assez de places disponibles');

    const blocked = await this.prisma.block.count({
      where: {
        OR: [
          { blockerId: userId, blockedId: trip.driverId },
          { blockerId: trip.driverId, blockedId: userId },
        ],
      },
    });
    // Message volontairement neutre : on ne révèle pas qu'un blocage existe.
    if (blocked) throw new NotFoundException('Trajet introuvable');

    const delay = await this.settings.bookingResponseHours();
    const expiresAt = responseDeadline(now, trip.departureAt, delay);
    const existing = await this.prisma.booking.findUnique({ where: { tripId_passengerId: { tripId: trip.id, passengerId: userId } } });

    let booking;
    try {
      if (!existing) {
        booking = await this.prisma.booking.create({
          data: { tripId: trip.id, passengerId: userId, seats, pickupLabel: dto.pickupLabel, dropoffLabel: dto.dropoffLabel, expiresAt },
        });
      } else if (existing.status === 'CANCELLED' || existing.status === 'EXPIRED') {
        // Nouvelle demande après annulation ou expiration : garde atomique sur l'état terminal.
        const res = await this.prisma.booking.updateMany({
          where: { id: existing.id, status: existing.status },
          data: { status: 'PENDING', seats, pickupLabel: dto.pickupLabel, dropoffLabel: dto.dropoffLabel, expiresAt, decidedAt: null, cancelledBy: null },
        });
        if (res.count !== 1) throw new ConflictException('Une demande est déjà en cours');
        booking = await this.prisma.booking.findUniqueOrThrow({ where: { id: existing.id } });
      } else {
        throw new ConflictException(existing.status === 'REJECTED' ? 'Votre demande a été refusée pour ce trajet' : 'Vous avez déjà une demande pour ce trajet');
      }
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Vous avez déjà une demande pour ce trajet');
      throw e;
    }

    const event = await this.prisma.bookingEvent.create({ data: { bookingId: booking.id, type: 'REQUESTED', actorId: userId } });
    const passenger = await this.prisma.user.findUnique({ where: { id: userId }, select: { firstName: true } });
    await this.notifications.enqueue(
      trip.driverId,
      'BOOKING_REQUESTED',
      { bookingId: booking.id, tripId: trip.id, seats, passengerName: passenger?.firstName ?? '' },
      `booking-requested:${event.id}`,
    );

    if (trip.driver.user.preferences?.autoAccept) {
      try {
        return await this.accept(trip.driverId, booking.id, now);
      } catch {
        // Plus de place ou conflit : la demande reste en attente de décision manuelle.
      }
    }
    return booking;
  }

  // --------------------------------------------------------------- décisions

  /**
   * Acceptation : c'est ici, et nulle part ailleurs, que les places sont consommées.
   * Décrément conditionnel en une seule requête SQL, dans la même transaction que le changement
   * d'état : deux acceptations simultanées ne peuvent jamais attribuer la dernière place deux fois.
   */
  async accept(driverId: string, bookingId: string, now = new Date()) {
    const booking = await this.ownedByDriver(driverId, bookingId);
    if (!canTransition(booking.status, 'ACCEPTED')) throw new ConflictException(`Réservation ${this.label(booking.status)}`);
    if (booking.expiresAt && booking.expiresAt <= now) throw new ConflictException('La demande a expiré');

    await this.prisma.$transaction(async (tx) => {
      const seats = await tx.$executeRaw(Prisma.sql`
        UPDATE "Trip" SET "seatsAvailable" = "seatsAvailable" - ${booking.seats}, "updatedAt" = now()
        WHERE id = ${booking.tripId} AND status = 'SCHEDULED' AND "seatsAvailable" >= ${booking.seats}
          AND "departureAt" > ${UTC_NOW}`);
      if (seats !== 1) throw new ConflictException('Plus assez de places sur ce trajet');

      const res = await tx.booking.updateMany({ where: { id: bookingId, status: 'PENDING' }, data: { status: 'ACCEPTED', decidedAt: now } });
      if (res.count !== 1) throw new ConflictException('Cette demande a déjà été traitée'); // annule aussi le décrément
      await tx.bookingEvent.create({ data: { bookingId, type: 'ACCEPTED', actorId: driverId } });
    });
    await this.notifications.enqueue(booking.passengerId, 'BOOKING_ACCEPTED', { bookingId, tripId: booking.tripId }, `booking-accepted:${bookingId}`);
    return this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
  }

  async reject(driverId: string, bookingId: string, reason?: string) {
    const booking = await this.ownedByDriver(driverId, bookingId);
    if (!canTransition(booking.status, 'REJECTED')) throw new ConflictException(`Réservation ${this.label(booking.status)}`);
    const res = await this.prisma.booking.updateMany({ where: { id: bookingId, status: 'PENDING' }, data: { status: 'REJECTED', decidedAt: new Date() } });
    if (res.count !== 1) throw new ConflictException('Cette demande a déjà été traitée');
    await this.prisma.bookingEvent.create({ data: { bookingId, type: 'REJECTED', actorId: driverId } });
    await this.notifications.enqueue(booking.passengerId, 'BOOKING_REJECTED', { bookingId, tripId: booking.tripId, reason: reason ?? null }, `booking-rejected:${bookingId}`);
    return this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
  }

  /** Annulation par le passager ou le conducteur ; libère la place si la réservation était acceptée. */
  async cancel(userId: string, bookingId: string, now = new Date()) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { trip: true } });
    if (!booking) throw new NotFoundException();
    const isPassenger = booking.passengerId === userId;
    const isDriver = booking.trip.driverId === userId;
    if (!isPassenger && !isDriver) throw new NotFoundException();
    if (!canTransition(booking.status, 'CANCELLED')) throw new ConflictException(`Réservation ${this.label(booking.status)}`);
    if (booking.trip.status !== 'SCHEDULED') throw new ConflictException('Le trajet a déjà commencé');

    const role = isPassenger ? 'PASSENGER' : 'DRIVER';
    const wasAccepted = booking.status === 'ACCEPTED';

    await this.prisma.$transaction(async (tx) => {
      // La garde sur l'état lu évite de libérer une place pour une réservation passée entre-temps à ACCEPTED.
      const res = await tx.booking.updateMany({
        where: { id: bookingId, status: booking.status },
        data: { status: 'CANCELLED', cancelledBy: role, decidedAt: now },
      });
      if (res.count !== 1) throw new ConflictException("L'état de la réservation a changé, réessayez");
      if (wasAccepted) {
        await tx.$executeRaw(Prisma.sql`
          UPDATE "Trip" SET "seatsAvailable" = LEAST("seatsAvailable" + ${booking.seats}, "seatsTotal"), "updatedAt" = now()
          WHERE id = ${booking.tripId}`);
      }
      await tx.bookingEvent.create({ data: { bookingId, type: `CANCELLED_BY_${role}`, actorId: userId } });
      if (isPassenger && wasAccepted && isLateCancellation(now, booking.trip.departureAt)) {
        await tx.bookingEvent.create({ data: { bookingId, type: 'LATE_CANCEL', actorId: userId } });
      }
    });

    const other = isPassenger ? booking.trip.driverId : booking.passengerId;
    await this.notifications.enqueue(other, 'BOOKING_CANCELLED', { bookingId, tripId: booking.tripId, by: role }, `booking-cancelled:${bookingId}:${role}`);
    return { cancelled: true };
  }

  /** Le conducteur signale l'absence d'un passager accepté, une fois l'heure de départ proche ou passée. */
  async markNoShow(driverId: string, bookingId: string, now = new Date()) {
    const booking = await this.ownedByDriver(driverId, bookingId);
    if (booking.status !== 'ACCEPTED') throw new ConflictException("Seul un passager accepté peut être signalé absent");
    const trip = await this.prisma.trip.findUniqueOrThrow({ where: { id: booking.tripId } });
    if (trip.departureAt.getTime() - now.getTime() > 15 * 60_000) throw new BadRequestException("Trop tôt pour signaler une absence");
    const already = await this.prisma.bookingEvent.count({ where: { bookingId, type: 'NO_SHOW' } });
    if (!already) await this.prisma.bookingEvent.create({ data: { bookingId, type: 'NO_SHOW', actorId: driverId } });
    return { noShow: true };
  }

  // ---------------------------------------------------------------- lectures

  mine(userId: string) {
    return this.prisma.booking.findMany({
      where: { passengerId: userId },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        trip: {
          select: {
            id: true, originLabel: true, destinationLabel: true, departureAt: true, status: true, fareXof: true,
            driver: { select: { user: { select: { firstName: true } } } },
          },
        },
      },
    });
  }

  async forTrip(driverId: string, tripId: string) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId }, select: { driverId: true } });
    if (!trip || trip.driverId !== driverId) throw new NotFoundException();
    // Jamais de numéro de téléphone : seuls le prénom et les libellés de prise en charge sont partagés.
    return this.prisma.booking.findMany({
      where: { tripId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, status: true, seats: true, pickupLabel: true, dropoffLabel: true, expiresAt: true, createdAt: true,
        passenger: { select: { id: true, firstName: true } },
      },
    });
  }

  // ----------------------------------------------------------- cycle du trajet

  async startTrip(driverId: string, tripId: string, now = new Date()) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip || trip.driverId !== driverId) throw new NotFoundException();
    if (trip.status !== 'SCHEDULED') throw new ConflictException('Ce trajet ne peut pas être démarré');
    if (trip.departureAt.getTime() - now.getTime() > 30 * 60_000) throw new BadRequestException('Trop tôt : le départ est dans plus de 30 minutes');

    const res = await this.prisma.trip.updateMany({ where: { id: tripId, status: 'SCHEDULED' }, data: { status: 'IN_PROGRESS' } });
    if (res.count !== 1) throw new ConflictException('Ce trajet a déjà été démarré');

    // Les demandes restées sans réponse ne peuvent plus être acceptées.
    await this.prisma.booking.updateMany({ where: { tripId, status: 'PENDING' }, data: { status: 'EXPIRED', decidedAt: now } });
    const accepted = await this.prisma.booking.findMany({ where: { tripId, status: 'ACCEPTED' }, select: { id: true, passengerId: true } });
    await Promise.all(accepted.map((b) => this.notifications.enqueue(b.passengerId, 'TRIP_STARTED', { tripId }, `trip-started:${b.id}`)));
    return { started: true, passengers: accepted.length };
  }

  async completeTrip(driverId: string, tripId: string, now = new Date()) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip || trip.driverId !== driverId) throw new NotFoundException();
    if (trip.status !== 'IN_PROGRESS') throw new ConflictException("Ce trajet n'est pas en cours");

    const res = await this.prisma.trip.updateMany({ where: { id: tripId, status: 'IN_PROGRESS' }, data: { status: 'COMPLETED' } });
    if (res.count !== 1) throw new ConflictException('Ce trajet est déjà terminé');

    const accepted = await this.prisma.booking.findMany({
      where: { tripId, status: 'ACCEPTED' },
      select: { id: true, passengerId: true, events: { where: { type: 'NO_SHOW' }, select: { id: true } } },
    });
    // Un passager absent n'a pas effectué le trajet : pas d'évaluation possible pour cette réservation.
    const travelled = accepted.filter((b) => b.events.length === 0);
    await this.prisma.booking.updateMany({ where: { id: { in: travelled.map((b) => b.id) } }, data: { completedAt: now } });
    await Promise.all(
      travelled.flatMap((b) => [
        this.notifications.enqueue(b.passengerId, 'REVIEW_REQUEST', { bookingId: b.id }, `review-request:${b.id}:passenger`),
        this.notifications.enqueue(driverId, 'REVIEW_REQUEST', { bookingId: b.id }, `review-request:${b.id}:driver`),
      ]),
    );
    return { completed: true, passengers: travelled.length };
  }

  // ------------------------------------------------------------------- utilitaires

  private async ownedByDriver(driverId: string, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { trip: { select: { driverId: true } } } });
    if (!booking || booking.trip.driverId !== driverId) throw new NotFoundException();
    return booking;
  }

  private label(status: string) {
    return ({ ACCEPTED: 'déjà acceptée', REJECTED: 'déjà refusée', EXPIRED: 'expirée', CANCELLED: 'annulée', PENDING: 'en attente' } as Record<string, string>)[status] ?? status;
  }
}
