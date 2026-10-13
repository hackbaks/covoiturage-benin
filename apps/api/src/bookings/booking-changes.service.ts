import { ConflictException, HttpException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { MODIFIABLE_STATUSES, canModify, modificationDeadline, priceDeltaXof } from './booking-modification';

const UTC_NOW = Prisma.sql`(now() AT TIME ZONE 'UTC')`;

/** Code renvoyé quand un changement de places exige un ajustement du paiement. */
export const PAYMENT_ADJUSTMENT_REQUIRED = 'PAYMENT_ADJUSTMENT_REQUIRED';
export const MODIFICATION_CLOSED = 'MODIFICATION_CLOSED';

/** Consentement explicite du passager à un complément de paiement (jamais de prélèvement sans lui). */
export interface TopUpConsent {
  /** Clé d'idempotence neuve, propre au complément. */
  key: string;
  method: string;
  phone: string;
}

export interface SeatsChange {
  bookingId: string;
  tripId: string;
  passengerId: string;
  driverId: string;
  fromSeats: number;
  toSeats: number;
  /** Prix par passager du trajet (null si inconnu). */
  fareXof: number | null;
  /** Variation du prix hors commission (négative = remboursement) ; null si le prix est inconnu. */
  priceDeltaXof: number | null;
  /** Identifiant du paiement lié à la réservation, s'il existe. */
  paymentId: string | null;
  /** Consentement au complément, fourni avec la demande d'augmentation. */
  consent?: TopUpConsent;
}

/** Résultat d'un branchement (ex. paiement) : l'ajustement a-t-il été pris en charge ? */
export interface SeatsChangeOutcome {
  handled: boolean;
  detail?: Record<string, unknown>;
}

/**
 * Point d'extension appelé APRÈS le changement atomique des places. Le module de paiement s'y branche pour
 * débiter ou rembourser la différence. S'il lève une erreur, le changement est annulé.
 */
export type SeatsChangedHandler = (change: SeatsChange) => Promise<SeatsChangeOutcome | void>;

@Injectable()
export class BookingChangesService {
  private readonly logger = new Logger(BookingChangesService.name);
  private readonly handlers: SeatsChangedHandler[] = [];

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly settings: SettingsService,
  ) {}

  /** Branche un gestionnaire `onSeatsChanged` (paiement, comptabilité…). */
  registerSeatsChangedHandler(handler: SeatsChangedHandler) {
    this.handlers.push(handler);
  }

  /** Appelle chaque gestionnaire ; l'ajustement est « pris en charge » si au moins l'un d'eux l'annonce. */
  async onSeatsChanged(change: SeatsChange): Promise<SeatsChangeOutcome> {
    let handled = false;
    const detail: Record<string, unknown> = {};
    for (const handler of this.handlers) {
      const outcome = await handler(change);
      if (outcome?.handled) handled = true;
      if (outcome?.detail) Object.assign(detail, outcome.detail);
    }
    return { handled, detail };
  }

  /**
   * Le passager change le nombre de places d'une réservation en attente ou acceptée, jusqu'à X heures avant le
   * départ. Pour une réservation acceptée, l'ajustement des places est atomique (garde SQL conditionnelle).
   */
  async changeSeats(userId: string, bookingId: string, seats: number, now = new Date(), consent?: TopUpConsent) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: {
        trip: { select: { id: true, driverId: true, departureAt: true, status: true, seatsAvailable: true, fareXof: true } },
        // Un seul paiement actif à la fois par réservation (index unique partiel) ; les tentatives échouées ou remboursées sont ignorées.
        payments: { where: { status: { in: ['PENDING', 'HELD', 'RELEASED', 'DISPUTED'] } }, select: { id: true, status: true }, take: 1 },
      },
    });
    if (!booking || booking.passengerId !== userId) throw new NotFoundException();
    if (!(MODIFIABLE_STATUSES as readonly string[]).includes(booking.status)) {
      throw new ConflictException('Seule une réservation en attente ou acceptée peut être modifiée');
    }
    if (seats === booking.seats) return { booking, changed: false, paymentAdjustment: null };

    const hours = await this.settings.bookingModifyUntilHours();
    if (!canModify(now, booking.trip.departureAt, hours)) {
      throw new ConflictException({
        message: `Modification impossible à moins de ${hours} h du départ`,
        code: MODIFICATION_CLOSED,
        deadline: modificationDeadline(booking.trip.departureAt, hours).toISOString(),
      });
    }
    if (booking.trip.status !== 'SCHEDULED') throw new ConflictException('Ce trajet a déjà commencé ou a été annulé');

    const payment = booking.payments[0];
    const paymentActive = !!payment;
    if (paymentActive && this.handlers.length === 0) {
      // Aucun module de paiement branché : on refuse plutôt que de laisser un paiement incohérent.
      throw new ConflictException({
        message: 'Cette réservation est payée : le changement de places exige un ajustement du paiement',
        code: PAYMENT_ADJUSTMENT_REQUIRED,
        deltaXof: priceDeltaXof(booking.trip.fareXof, booking.seats, seats),
      });
    }

    await this.applySeats(booking.id, booking.tripId, booking.status, booking.seats, seats, userId);
    const change: SeatsChange = {
      bookingId,
      tripId: booking.tripId,
      passengerId: userId,
      driverId: booking.trip.driverId,
      fromSeats: booking.seats,
      toSeats: seats,
      fareXof: booking.trip.fareXof,
      priceDeltaXof: priceDeltaXof(booking.trip.fareXof, booking.seats, seats),
      paymentId: payment?.id ?? null,
      consent,
    };

    let outcome: SeatsChangeOutcome;
    try {
      outcome = await this.onSeatsChanged(change);
    } catch (e) {
      // Le paiement n'a pas pu suivre : on remet les places comme avant.
      this.logger.error(`Ajustement refusé pour ${bookingId} : ${(e as Error).message}`);
      await this.applySeats(booking.id, booking.tripId, booking.status, seats, booking.seats, userId).catch(() => undefined);
      // Une réponse métier claire (consentement manquant, débit refusé, litige) est transmise telle quelle.
      if (e instanceof HttpException) throw e;
      throw new ConflictException({ message: "L'ajustement du paiement a échoué : réservation inchangée", code: PAYMENT_ADJUSTMENT_REQUIRED });
    }

    const event = await this.prisma.bookingEvent.findFirst({ where: { bookingId, type: 'SEATS_CHANGED' }, orderBy: { createdAt: 'desc' }, select: { id: true } });
    await this.notifications.enqueue(
      booking.trip.driverId,
      'BOOKING_SEATS_CHANGED',
      { bookingId, tripId: booking.tripId, from: booking.seats, to: seats },
      `booking-seats:${bookingId}:${event?.id ?? seats}`,
    );
    return {
      booking: await this.prisma.booking.findUniqueOrThrow({ where: { id: bookingId } }),
      changed: true,
      paymentAdjustment:
        change.priceDeltaXof === null || change.priceDeltaXof === 0
          ? null
          : { code: PAYMENT_ADJUSTMENT_REQUIRED, deltaXof: change.priceDeltaXof, handled: outcome.handled },
    };
  }

  /** Ajuste réservation et places dans une transaction : aucune survente possible même en concurrence. */
  private async applySeats(bookingId: string, tripId: string, status: string, from: number, to: number, actorId: string) {
    await this.prisma.$transaction(async (tx) => {
      if (status === 'ACCEPTED') {
        const delta = to - from;
        const moved =
          delta > 0
            ? await tx.$executeRaw(Prisma.sql`
                UPDATE "Trip" SET "seatsAvailable" = "seatsAvailable" - ${delta}, "updatedAt" = now()
                WHERE id = ${tripId} AND status = 'SCHEDULED' AND "seatsAvailable" >= ${delta} AND "departureAt" > ${UTC_NOW}`)
            : await tx.$executeRaw(Prisma.sql`
                UPDATE "Trip" SET "seatsAvailable" = LEAST("seatsAvailable" + ${-delta}, "seatsTotal"), "updatedAt" = now()
                WHERE id = ${tripId}`);
        if (moved !== 1) throw new ConflictException('Plus assez de places sur ce trajet');
      } else {
        const trip = await tx.trip.findUniqueOrThrow({ where: { id: tripId }, select: { seatsAvailable: true } });
        if (to > trip.seatsAvailable) throw new ConflictException('Plus assez de places sur ce trajet');
      }
      // Garde sur l'état et le nombre de places lus : deux modifications simultanées ne s'additionnent pas.
      const res = await tx.booking.updateMany({ where: { id: bookingId, status: status as 'PENDING' | 'ACCEPTED', seats: from }, data: { seats: to } });
      if (res.count !== 1) throw new ConflictException("La réservation a changé entre-temps, réessayez");
      await tx.bookingEvent.create({ data: { bookingId, type: 'SEATS_CHANGED', actorId } });
    });
  }
}
