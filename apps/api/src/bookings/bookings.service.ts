import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { PAYMENT_WINDOW_MS } from '../payments/constants';
import { refundBookingFunds, releaseHeldPayment } from '../payments/settlement-ops';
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
    const trip = await this.prisma.trip.findUnique({ where: { id: dto.tripId } });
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

    // Prix > 0 et paiement intégré actif : la demande attend son paiement (séquestre) avant d'être transmise au conducteur.
    const needsPayment = (trip.fareXof ?? 0) * seats > 0 && (await this.settings.paymentsEnabled());
    const delay = await this.settings.bookingResponseHours();
    const expiresAt = needsPayment
      ? new Date(Math.min(now.getTime() + PAYMENT_WINDOW_MS, trip.departureAt.getTime()))
      : responseDeadline(now, trip.departureAt, delay);
    const status = needsPayment ? 'AWAITING_PAYMENT' : 'PENDING';
    const existing = await this.prisma.booking.findUnique({ where: { tripId_passengerId: { tripId: trip.id, passengerId: userId } } });

    let booking;
    try {
      if (!existing) {
        booking = await this.prisma.booking.create({
          data: { tripId: trip.id, passengerId: userId, seats, status, pickupLabel: dto.pickupLabel, dropoffLabel: dto.dropoffLabel, expiresAt },
        });
      } else if (existing.status === 'CANCELLED' || existing.status === 'EXPIRED') {
        // Nouvelle demande après annulation ou expiration : garde atomique sur l'état terminal.
        const res = await this.prisma.booking.updateMany({
          where: { id: existing.id, status: existing.status },
          data: { status, seats, pickupLabel: dto.pickupLabel, dropoffLabel: dto.dropoffLabel, expiresAt, decidedAt: null, cancelledBy: null },
        });
        if (res.count !== 1) throw new ConflictException('Une demande est déjà en cours');
        booking = await this.prisma.booking.findUniqueOrThrow({ where: { id: existing.id } });
      } else if (existing.status === 'AWAITING_PAYMENT' && existing.expiresAt && existing.expiresAt > now) {
        return existing; // demande déjà créée : le passager n'a plus qu'à payer
      } else {
        throw new ConflictException(existing.status === 'REJECTED' ? 'Votre demande a été refusée pour ce trajet' : 'Vous avez déjà une demande pour ce trajet');
      }
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Vous avez déjà une demande pour ce trajet');
      throw e;
    }

    // En attente de paiement : le conducteur n'est ni notifié ni informé tant que les fonds ne sont pas en séquestre.
    if (needsPayment) {
      await this.prisma.bookingEvent.create({ data: { bookingId: booking.id, type: 'AWAITING_PAYMENT', actorId: userId } });
      return booking;
    }
    return this.announceRequest(booking.id, now);
  }

  /**
   * Transmet une demande au conducteur : événement, notification, puis acceptation automatique si activée.
   * Appelée à la création (trajet gratuit) ou une fois le paiement placé en séquestre.
   */
  async announceRequest(bookingId: string, now = new Date()) {
    const booking = await this.prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
      include: {
        trip: { select: { driverId: true, driver: { select: { user: { select: { preferences: { select: { autoAccept: true } } } } } } } },
        passenger: { select: { firstName: true } },
      },
    });
    const event = await this.prisma.bookingEvent.create({ data: { bookingId, type: 'REQUESTED', actorId: booking.passengerId } });
    await this.notifications.enqueue(
      booking.trip.driverId,
      'BOOKING_REQUESTED',
      { bookingId, tripId: booking.tripId, seats: booking.seats, passengerName: booking.passenger.firstName ?? '' },
      `booking-requested:${event.id}`,
    );

    if (booking.trip.driver.user.preferences?.autoAccept) {
      try {
        return await this.accept(booking.trip.driverId, bookingId, now);
      } catch {
        // Plus de place ou conflit : la demande reste en attente de décision manuelle.
      }
    }
    return this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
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

    let seatsLeft = 0;
    await this.prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<{ seatsAvailable: number }[]>(Prisma.sql`
        UPDATE "Trip" SET "seatsAvailable" = "seatsAvailable" - ${booking.seats}, "updatedAt" = now()
        WHERE id = ${booking.tripId} AND status = 'SCHEDULED' AND "seatsAvailable" >= ${booking.seats}
          AND "departureAt" > ${UTC_NOW}
        RETURNING "seatsAvailable"`);
      if (rows.length !== 1) throw new ConflictException('Plus assez de places sur ce trajet');
      seatsLeft = rows[0].seatsAvailable;

      const res = await tx.booking.updateMany({ where: { id: bookingId, status: 'PENDING' }, data: { status: 'ACCEPTED', decidedAt: now } });
      if (res.count !== 1) throw new ConflictException('Cette demande a déjà été traitée'); // annule aussi le décrément
      await tx.bookingEvent.create({ data: { bookingId, type: 'ACCEPTED', actorId: driverId } });
    });
    await this.notifications.enqueue(booking.passengerId, 'BOOKING_ACCEPTED', { bookingId, tripId: booking.tripId }, `booking-accepted:${bookingId}`);
    await this.notifyDriverOfConfirmation(driverId, booking, seatsLeft);
    return this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
  }

  /** 8.2 / 8.3 : le conducteur sait qui arrive et combien de places restent ; il est prévenu quand le trajet devient complet. */
  private async notifyDriverOfConfirmation(driverId: string, booking: { id: string; tripId: string; passengerId: string; seats: number }, seatsLeft: number) {
    const passenger = await this.prisma.user.findUnique({ where: { id: booking.passengerId }, select: { firstName: true } });
    await this.notifications.enqueue(
      driverId,
      'BOOKING_CONFIRMED',
      { bookingId: booking.id, tripId: booking.tripId, seats: booking.seats, seatsLeft, passengerName: passenger?.firstName ?? '' },
      `booking-confirmed:${booking.id}`,
    );
    if (seatsLeft === 0) await this.notifications.enqueue(driverId, 'TRIP_FULL', { tripId: booking.tripId, bookingId: booking.id }, `trip-full:${booking.id}`);
  }

  async reject(driverId: string, bookingId: string, reason?: string) {
    const booking = await this.ownedByDriver(driverId, bookingId);
    if (!canTransition(booking.status, 'REJECTED')) throw new ConflictException(`Réservation ${this.label(booking.status)}`);
    const now = new Date();
    // Refus et remboursement intégral dans la même transaction : jamais l'un sans l'autre.
    await this.prisma.$transaction(async (tx) => {
      const res = await tx.booking.updateMany({ where: { id: bookingId, status: 'PENDING' }, data: { status: 'REJECTED', decidedAt: now } });
      if (res.count !== 1) throw new ConflictException('Cette demande a déjà été traitée');
      await tx.bookingEvent.create({ data: { bookingId, type: 'REJECTED', actorId: driverId } });
      await refundBookingFunds(tx, bookingId, 'DRIVER_REJECTED', { now });
    });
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
    if (!isPassenger && booking.status === 'AWAITING_PAYMENT') throw new NotFoundException(); // le conducteur ne voit pas encore la demande
    if (!canTransition(booking.status, 'CANCELLED')) throw new ConflictException(`Réservation ${this.label(booking.status)}`);
    if (booking.trip.status !== 'SCHEDULED') throw new ConflictException('Le trajet a déjà commencé');

    const role = isPassenger ? 'PASSENGER' : 'DRIVER';
    const wasAccepted = booking.status === 'ACCEPTED';
    // Barème : seul le passager qui annule une réservation déjà acceptée subit une pénalité éventuelle ;
    // tout autre cas (demande pas encore acceptée, annulation par le conducteur) est remboursé intégralement.
    const money = { now, commission: await this.settings.commission(), payoutDelayHours: await this.settings.payoutDelayHours() };
    const policy = isPassenger && wasAccepted
      ? { cancellation: await this.settings.cancellationPolicy(), hoursBeforeDeparture: (booking.trip.departureAt.getTime() - now.getTime()) / 3_600_000 }
      : undefined;
    const outcome: { refund?: { refundXof: number; penaltyXof: number } } = {};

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
      const queued = await refundBookingFunds(tx, bookingId, isPassenger ? 'PASSENGER_CANCELLED' : 'DRIVER_CANCELLED', money, policy);
      if (queued) outcome.refund = { refundXof: queued.refundXof, penaltyXof: queued.penaltyXof };
      if (isPassenger && wasAccepted && isLateCancellation(now, booking.trip.departureAt)) {
        await tx.bookingEvent.create({ data: { bookingId, type: 'LATE_CANCEL', actorId: userId } });
      }
    });

    const other = isPassenger ? booking.trip.driverId : booking.passengerId;
    await this.notifications.enqueue(other, 'BOOKING_CANCELLED', { bookingId, tripId: booking.tripId, by: role }, `booking-cancelled:${bookingId}:${role}`);
    return outcome.refund ? { cancelled: true, refund: outcome.refund } : { cancelled: true };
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
        payments: { select: { id: true, status: true, passengerPaysXof: true, refundedXof: true }, orderBy: { createdAt: 'desc' }, take: 1 },
        trip: {
          select: {
            id: true, originLabel: true, destinationLabel: true, departureAt: true, status: true, fareXof: true,
            driver: { select: { user: { select: { firstName: true } } } },
          },
        },
      },
    });
  }

  /** Demandes reçues sur mes trajets (vue conducteur) : jamais de numéro, jamais de demande non payée. */
  asDriver(driverId: string) {
    return this.prisma.booking.findMany({
      where: { trip: { driverId }, status: { not: 'AWAITING_PAYMENT' } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true, tripId: true, status: true, seats: true, pickupLabel: true, dropoffLabel: true, expiresAt: true, createdAt: true,
        passenger: { select: { id: true, firstName: true } },
        trip: { select: { originLabel: true, destinationLabel: true, departureAt: true, status: true } },
      },
    });
  }

  /**
   * Confirmation après paiement (8.1 étape 6) : rejouable. Une réservation payée dont l'annonce au conducteur
   * a échoué est retransmise ici ; une réservation sans paiement confirmé est refusée.
   */
  async confirm(userId: string, bookingId: string, now = new Date()) {
    const found = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { payments: { select: { status: true }, orderBy: { createdAt: 'desc' }, take: 1 } },
    });
    if (!found || found.passengerId !== userId) throw new NotFoundException();
    if (found.status === 'AWAITING_PAYMENT') throw new ConflictException("Le paiement n'est pas encore confirmé");
    if (found.status !== 'PENDING' && found.status !== 'ACCEPTED') throw new ConflictException(`Réservation ${this.label(found.status)}`);

    if (found.status === 'PENDING') {
      const announced = await this.prisma.bookingEvent.count({ where: { bookingId, type: 'REQUESTED' } });
      if (!announced) await this.announceRequest(bookingId, now);
    }
    const booking = await this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId } });
    return { confirmed: true, booking, paymentStatus: found.payments[0]?.status ?? null };
  }

  async forTrip(driverId: string, tripId: string) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId }, select: { driverId: true } });
    if (!trip || trip.driverId !== driverId) throw new NotFoundException();
    // Jamais de numéro de téléphone : seuls le prénom et les libellés de prise en charge sont partagés.
    const rows = await this.prisma.booking.findMany({
      where: { tripId, status: { not: 'AWAITING_PAYMENT' } },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true, status: true, seats: true, pickupLabel: true, dropoffLabel: true, expiresAt: true, createdAt: true,
        passenger: { select: { id: true, firstName: true, identityStatus: true } },
        // Statut du paiement seulement : le conducteur ne voit ni montant payé par le passager ni moyen de paiement.
        payments: { select: { status: true }, orderBy: { createdAt: 'desc' }, take: 1 },
      },
    });
    return rows.map(({ passenger: { identityStatus, ...p }, ...b }) => ({ ...b, passenger: { ...p, identityVerified: identityStatus === 'VERIFIED' } }));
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
    const waiting = await this.prisma.booking.findMany({ where: { tripId, status: { in: ['PENDING', 'AWAITING_PAYMENT'] } }, select: { id: true, status: true } });
    for (const b of waiting) {
      await this.prisma.$transaction(async (tx) => {
        const res = await tx.booking.updateMany({ where: { id: b.id, status: b.status }, data: { status: 'EXPIRED', decidedAt: now } });
        if (res.count === 1) await refundBookingFunds(tx, b.id, 'BOOKING_EXPIRED', { now });
      });
    }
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
    // Fonds du séquestre libérés pour toutes les réservations menées à terme (un passager absent a payé sa place : il la perd).
    // Un paiement en litige reste gelé.
    const payoutDelayHours = await this.settings.payoutDelayHours();
    const payments = await this.prisma.payment.findMany({ where: { bookingId: { in: accepted.map((b) => b.id) }, status: 'HELD' }, select: { id: true } });
    for (const p of payments) await this.prisma.$transaction((tx) => releaseHeldPayment(tx, p.id, { now, payoutDelayHours }));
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
