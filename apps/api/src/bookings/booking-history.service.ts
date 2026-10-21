import { Injectable, NotFoundException, Optional } from '@nestjs/common';
import { BookingStatus, Prisma } from '@prisma/client';
import { cancellationTermsFor, cancellationTiersView, hoursBeforeDeparture } from '../payments/money';
import { passengerPaymentView } from '../payments/payment-summary';
import { previewBookingRefund } from '../payments/settlement-ops';
import { SettingsService } from '../settings/settings.service';
import { canTransition } from './booking-rules';
import { PrismaService } from '../prisma/prisma.service';

export interface BookingHistoryQuery {
  status?: BookingStatus;
  from?: Date;
  to?: Date;
  take?: number;
  skip?: number;
}

export const MAX_HISTORY_PAGE = 50;
const DEFAULT_PAGE = 20;

const TRIP_SUMMARY = {
  id: true,
  originLabel: true,
  destinationLabel: true,
  departureAt: true,
  status: true,
  fareXof: true,
  currencyCode: true,
  driverId: true,
  driver: { select: { user: { select: { firstName: true } } } },
  vehicle: { select: { brand: true, model: true, color: true } },
} satisfies Prisma.TripSelect;

const REVIEW_SUMMARY = { id: true, authorId: true, targetId: true, rating: true, comment: true, moderated: true, createdAt: true } satisfies Prisma.ReviewSelect;

const PAYMENT_SUMMARY = { id: true, status: true, passengerPaysXof: true, refundedXof: true } satisfies Prisma.PaymentSelect;
const LATEST_PAYMENT = { select: PAYMENT_SUMMARY, orderBy: { createdAt: 'desc' }, take: 1 } satisfies Prisma.Booking$paymentsArgs;

type Row = Prisma.BookingGetPayload<{ include: { trip: { select: typeof TRIP_SUMMARY }; reviews: { select: typeof REVIEW_SUMMARY }; payments: typeof LATEST_PAYMENT } }>;

/** Présente une réservation : conducteur, véhicule, avis donné et reçu (commentaire reçu masqué tant qu'il n'est pas modéré). */
export function presentBooking(b: Row, userId: string, now = new Date()) {
  const { trip, reviews, payments, ...booking } = b;
  const given = reviews.find((r) => r.authorId === userId);
  const received = reviews.find((r) => r.targetId === userId);
  return {
    ...booking,
    // Devise de la réservation = celle du trajet.
    currencyCode: trip.currencyCode,
    phase: trip.status === 'IN_PROGRESS' ? 'CURRENT' : trip.status === 'COMPLETED' || trip.status === 'CANCELLED' || trip.status === 'ARCHIVED' || trip.departureAt < now ? 'PAST' : 'UPCOMING',
    trip: {
      id: trip.id,
      originLabel: trip.originLabel,
      destinationLabel: trip.destinationLabel,
      departureAt: trip.departureAt,
      status: trip.status,
      fareXof: trip.fareXof,
      currencyCode: trip.currencyCode,
    },
    driver: { id: trip.driverId, firstName: trip.driver.user.firstName },
    vehicle: trip.vehicle,
    // Montant payé et statut du paiement (12.2) ; null pour une réservation gratuite ou jamais payée.
    payment: passengerPaymentView(payments[0]),
    paymentStatus: payments[0]?.status ?? null,
    reviewGiven: given ? { id: given.id, rating: given.rating, comment: given.comment, createdAt: given.createdAt } : null,
    reviewReceived: received ? { id: received.id, rating: received.rating, comment: received.moderated ? received.comment : null, createdAt: received.createdAt } : null,
  };
}

/** Historique et détail des réservations du passager (spec 12.2), avec pagination bornée. */
@Injectable()
export class BookingHistoryService {
  private readonly settings: SettingsService;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() settings?: SettingsService,
  ) {
    this.settings = settings ?? new SettingsService(prisma);
  }

  async history(userId: string, q: BookingHistoryQuery, now = new Date()) {
    const page = { take: Math.min(Math.max(q.take ?? DEFAULT_PAGE, 1), MAX_HISTORY_PAGE), skip: Math.max(q.skip ?? 0, 0) };
    const where: Prisma.BookingWhereInput = {
      passengerId: userId,
      ...(q.status ? { status: q.status } : {}),
      ...(q.from || q.to ? { trip: { departureAt: { ...(q.from ? { gte: q.from } : {}), ...(q.to ? { lte: q.to } : {}) } } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.booking.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        ...page,
        include: { trip: { select: TRIP_SUMMARY }, reviews: { select: REVIEW_SUMMARY }, payments: LATEST_PAYMENT },
      }),
      this.prisma.booking.count({ where }),
    ]);
    return { total, ...page, items: rows.map((r) => presentBooking(r, userId, now)) };
  }

  async detail(userId: string, bookingId: string, now = new Date()) {
    const row = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { trip: { select: TRIP_SUMMARY }, reviews: { select: REVIEW_SUMMARY }, payments: LATEST_PAYMENT },
    });
    if (!row || (row.passengerId !== userId && row.trip.driverId !== userId)) throw new NotFoundException();
    const [cancellation, commission] = await Promise.all([this.settings.cancellationForBooking(bookingId), this.settings.commissionForBooking(bookingId)]);

    // « Si j'annule maintenant » : réservé au passager, seulement tant que l'annulation est possible et qu'un paiement est retenu.
    // Même règle (`cancellationTermsFor`) et même calcul (`previewBookingRefund`) que l'annulation réelle.
    const cancellable = row.passengerId === userId && canTransition(row.status, 'CANCELLED') && row.trip.status === 'SCHEDULED';
    const refundIfCancelledNowXof = cancellable
      ? await previewBookingRefund(
          this.prisma,
          bookingId,
          cancellationTermsFor({ byPassenger: true, bookingAccepted: row.status === 'ACCEPTED', cancellation: cancellation.policy, departureAt: row.trip.departureAt, now }),
        )
      : null;

    return {
      ...presentBooking(row, userId, now),
      // Règles figées par la réservation (jamais celles en vigueur aujourd'hui).
      cancellationPolicy: {
        version: cancellation.version,
        tiers: cancellationTiersView(cancellation.policy),
        hoursBeforeDeparture: hoursBeforeDeparture(row.trip.departureAt, now),
        refundIfCancelledNowXof,
      },
      commissionVersion: commission.version,
    };
  }
}
