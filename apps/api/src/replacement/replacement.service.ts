import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import type { Env } from '../config/env';
import { MatchingService } from '../matching/matching.service';
import { NotificationsService } from '../notifications/notifications.service';
import { computeAmounts } from '../payments/money';
import { refundBookingFunds } from '../payments/settlement-ops';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { TripsService } from '../trips/trips.service';
import { offerExpiry, searchWindow, selectCandidates } from './replacement.rules';

const OPEN_CASE = ['SEARCHING', 'OFFERED'] as const;
const BATCH = 20;
/** Un trajet de remplacement est cherché dans un rayon (km) autour du départ et de l'arrivée initiaux. */
const KM = 1000;

export type RefundOutcome = 'REFUND_NO_ALTERNATIVE' | 'REFUND_EXPIRED' | 'REFUND_DECLINED' | 'REFUND_REQUESTED';

/** Recherche de trajets de remplacement, propositions, refus, expiration et remboursement automatique (spécification 10). */
@Injectable()
export class ReplacementService {
  private readonly logger = new Logger(ReplacementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly matching: MatchingService,
    private readonly trips: TripsService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  // -------------------------------------------------------------------- tâche

  @Interval(30_000)
  async tick() {
    if (!this.config.get('JOBS_ENABLED', { infer: true })) return;
    await this.processPending().catch((e) => this.logger.error(`Remplacements : ${e.message}`));
    await this.expireOffers().catch((e) => this.logger.error(`Propositions expirées : ${e.message}`));
  }

  /** Recherche pour chaque dossier en attente. Un dossier en erreur ne bloque pas les autres. */
  async processPending(now = new Date()): Promise<number> {
    const pending = await this.prisma.replacementCase.findMany({ where: { status: 'SEARCHING' }, orderBy: { createdAt: 'asc' }, take: BATCH, select: { id: true } });
    let done = 0;
    for (const { id } of pending) {
      try {
        await this.processCase(id, now);
        done++;
      } catch (e) {
        this.logger.error(`Dossier de remplacement ${id} : ${(e as Error).message}`);
      }
    }
    return done;
  }

  /** Cherche 1 à 3 trajets compatibles et les propose ; à défaut, rembourse intégralement (10.5). */
  async processCase(caseId: string, now = new Date()): Promise<'OFFERED' | 'REFUNDED' | 'SKIPPED'> {
    const c = await this.prisma.replacementCase.findUnique({
      where: { id: caseId },
      include: { booking: { select: { id: true, passengerId: true, seats: true, trip: { select: { id: true, departureAt: true, countryId: true, country: { select: { timezone: true } } } } } } },
    });
    if (!c || c.status !== 'SEARCHING') return 'SKIPPED';
    const payment = await this.prisma.payment.findFirst({ where: { bookingId: c.bookingId, status: { in: ['HELD', 'DISPUTED'] } }, select: { status: true } });
    if (payment?.status === 'DISPUTED') return 'SKIPPED'; // fonds en litige : l'arbitrage de l'incident prime

    const candidates = await this.findCandidates(c, !payment, now);
    if (!candidates.length) {
      return (await this.refundCase(caseId, 'REFUND_NO_ALTERNATIVE', now)) ? 'REFUNDED' : 'SKIPPED';
    }
    const expiresAt = offerExpiry(now, await this.settings.replacementOfferHours(), c.booking.trip.departureAt);
    const moved = await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.replacementCase.updateMany({ where: { id: caseId, status: 'SEARCHING' }, data: { status: 'OFFERED' } });
      if (claimed.count !== 1) return false;
      await tx.replacementOffer.createMany({ data: candidates.map((r) => ({ bookingId: c.bookingId, tripId: r.tripId, expiresAt })), skipDuplicates: true });
      return true;
    });
    if (!moved) return 'SKIPPED';
    await this.notifications.enqueue(c.booking.passengerId, 'REPLACEMENT_OFFERED', { bookingId: c.bookingId, tripId: c.tripId, count: candidates.length }, `replacement-offered:${caseId}`);
    return 'OFFERED';
  }

  private async findCandidates(
    c: { tripId: string; bookingId: string; booking: { passengerId: string; seats: number; trip: { departureAt: Date; countryId: string; country: { timezone: string } } } },
    freeOnly: boolean,
    now: Date,
  ) {
    const coords = await this.trips.coords(c.tripId);
    const window = searchWindow(c.booking.trip.departureAt, now, c.booking.trip.country.timezone);
    if (!coords || !window) return [];
    const radiusM = (await this.settings.replacementRadiusKm()) * KM;
    const { results } = await this.matching.search(
      c.booking.passengerId,
      {
        originLat: coords.originLat, originLng: coords.originLng, destLat: coords.destinationLat, destLng: coords.destinationLng,
        departAt: window.departAt, windowMin: window.windowMin, seats: c.booking.seats,
        maxWalkM: radiusM, originRadiusM: radiusM, destRadiusM: radiusM, sort: 'time',
      },
      { log: false },
    );
    // Un trajet où le passager a déjà une réservation en cours n'est pas proposé.
    const booked = await this.prisma.booking.findMany({
      where: { passengerId: c.booking.passengerId, status: { in: ['AWAITING_PAYMENT', 'PENDING', 'ACCEPTED'] } },
      select: { tripId: true },
    });
    const paymentsEnabled = await this.settings.paymentsEnabled(c.booking.trip.countryId);
    return selectCandidates(results, {
      originalTripId: c.tripId,
      originalDeparture: c.booking.trip.departureAt,
      seats: c.booking.seats,
      excludeTripIds: new Set(booked.map((b) => b.tripId)),
      freeOnly: freeOnly && paymentsEnabled,
      timeZone: c.booking.trip.country.timezone,
    });
  }

  /** Propositions échues : sans autre proposition ouverte, le passager est remboursé intégralement. */
  async expireOffers(now = new Date()): Promise<number> {
    const due = await this.prisma.replacementOffer.findMany({ where: { status: 'OFFERED', expiresAt: { lte: now } }, select: { id: true, bookingId: true }, take: 200 });
    if (!due.length) return 0;
    await this.prisma.replacementOffer.updateMany({ where: { id: { in: due.map((o) => o.id) }, status: 'OFFERED' }, data: { status: 'EXPIRED', decidedAt: now } });
    for (const bookingId of new Set(due.map((o) => o.bookingId))) await this.refundIfNoOpenOffer(bookingId, 'REFUND_EXPIRED', now);
    return due.length;
  }

  private async refundIfNoOpenOffer(bookingId: string, outcome: RefundOutcome, now: Date) {
    const open = await this.prisma.replacementOffer.count({ where: { bookingId, status: 'OFFERED' } });
    if (open > 0) return false;
    const c = await this.prisma.replacementCase.findUnique({ where: { bookingId }, select: { id: true } });
    return c ? this.refundCase(c.id, outcome, now) : false;
  }

  /**
   * Clôt le dossier par un remboursement intégral des fonds en séquestre (garde atomique : un seul remboursement même si
   * le passager, l'expiration et la tâche agissent en même temps). Les fonds en litige ne sont jamais remboursés ici.
   */
  async refundCase(caseId: string, outcome: RefundOutcome, now = new Date()): Promise<boolean> {
    const c = await this.prisma.replacementCase.findUnique({ where: { id: caseId }, include: { booking: { select: { passengerId: true } } } });
    if (!c) return false;
    const payment = await this.prisma.payment.findFirst({ where: { bookingId: c.bookingId, status: { in: ['HELD', 'DISPUTED'] } } });
    if (payment?.status === 'DISPUTED') return false;
    const amountXof = payment ? payment.passengerPaysXof - payment.refundedXof : 0;

    const done = await this.prisma.$transaction(async (tx) => {
      const closed = await tx.replacementCase.updateMany({ where: { id: caseId, status: { in: [...OPEN_CASE] } }, data: { status: 'REFUNDED', outcome, resolvedAt: now } });
      if (closed.count !== 1) return false;
      await tx.replacementOffer.updateMany({ where: { bookingId: c.bookingId, status: 'OFFERED' }, data: { status: outcome === 'REFUND_EXPIRED' ? 'EXPIRED' : 'DECLINED', decidedAt: now } });
      await refundBookingFunds(tx, c.bookingId, `REPLACEMENT_${outcome}`, { now });
      return true;
    });
    if (!done) return false;
    const type = outcome === 'REFUND_NO_ALTERNATIVE' ? 'REPLACEMENT_NO_ALTERNATIVE' : 'REPLACEMENT_REFUND';
    await this.notifications.enqueue(c.booking.passengerId, type, { bookingId: c.bookingId, amountXof }, `replacement-refund:${caseId}`);
    return true;
  }

  // ------------------------------------------------------------ côté passager

  private async ownCase(userId: string, bookingId: string) {
    const c = await this.prisma.replacementCase.findUnique({ where: { bookingId }, include: { booking: { select: { passengerId: true, seats: true } } } });
    if (!c || c.booking.passengerId !== userId) throw new NotFoundException('Aucune recherche de remplacement pour cette réservation');
    return c;
  }

  /** Propositions en cours (lance la recherche tout de suite si la tâche n'est pas encore passée). */
  async alternatives(userId: string, bookingId: string, now = new Date()) {
    let c = await this.ownCase(userId, bookingId);
    if (c.status === 'SEARCHING') {
      await this.processCase(c.id, now);
      c = await this.ownCase(userId, bookingId);
    }
    const [offers, payment, commission] = await Promise.all([
      this.prisma.replacementOffer.findMany({
        where: { bookingId, status: 'OFFERED', expiresAt: { gt: now } },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.payment.findFirst({ where: { bookingId, status: { in: ['HELD', 'DISPUTED'] } }, select: { passengerPaysXof: true, refundedXof: true } }),
      this.settings.commission(),
    ]);
    const trips = await this.prisma.trip.findMany({
      where: { id: { in: offers.map((o) => o.tripId) } },
      select: {
        id: true, originLabel: true, destinationLabel: true, departureAt: true, seatsAvailable: true, fareXof: true, currencyCode: true,
        driver: { select: { user: { select: { firstName: true } } } },
      },
    });
    const paidXof = payment ? payment.passengerPaysXof - payment.refundedXof : 0;
    return {
      bookingId,
      status: c.status,
      outcome: c.outcome,
      paidXof,
      offers: offers.flatMap((o) => {
        const t = trips.find((x) => x.id === o.tripId);
        if (!t) return [];
        const newPays = computeAmounts(t.fareXof ?? 0, c.booking.seats, commission).passengerPaysXof;
        const deltaXof = payment ? newPays - paidXof : 0;
        return [{
          offerId: o.id, tripId: t.id, expiresAt: o.expiresAt, currencyCode: t.currencyCode,
          trip: { originLabel: t.originLabel, destinationLabel: t.destinationLabel, departureAt: t.departureAt, seatsAvailable: t.seatsAvailable, fareXof: t.fareXof },
          driver: { firstName: t.driver.user.firstName },
          payment: { newTotalXof: newPays, deltaXof, topUpRequired: deltaXof > 0, refundXof: deltaXof < 0 ? -deltaXof : 0 },
        }];
      }),
    };
  }

  /** Refus d'une proposition ; la dernière refusée vaut demande de remboursement intégral. */
  async decline(userId: string, bookingId: string, offerId: string, now = new Date()) {
    const c = await this.ownCase(userId, bookingId);
    if (!OPEN_CASE.includes(c.status as 'SEARCHING')) throw new ConflictException('Ce dossier de remplacement est déjà clos');
    const res = await this.prisma.replacementOffer.updateMany({ where: { id: offerId, bookingId, status: 'OFFERED' }, data: { status: 'DECLINED', decidedAt: now } });
    if (res.count !== 1) throw new NotFoundException('Proposition introuvable ou déjà traitée');
    const refunded = await this.refundIfNoOpenOffer(bookingId, 'REFUND_DECLINED', now);
    return { declined: true, refunded };
  }

  /** « Demander un remboursement » : toutes les propositions sont abandonnées et les fonds rendus intégralement. */
  async requestRefund(userId: string, bookingId: string, now = new Date()) {
    const c = await this.ownCase(userId, bookingId);
    if (!OPEN_CASE.includes(c.status as 'SEARCHING')) throw new ConflictException('Ce dossier de remplacement est déjà clos');
    const refunded = await this.refundCase(c.id, 'REFUND_REQUESTED', now);
    if (!refunded) throw new ConflictException('Remboursement impossible pour le moment (paiement en litige ou déjà traité)');
    return { refunded: true };
  }

  // ----------------------------------------------------------- suivi (admin)

  async adminList(q: { status?: string; take?: number; skip?: number }) {
    const take = Math.min(Math.max(q.take ?? 50, 1), 100);
    const skip = Math.max(q.skip ?? 0, 0);
    const where: Prisma.ReplacementCaseWhereInput = q.status ? { status: q.status as 'SEARCHING' } : {};
    const [rows, total, byStatus] = await Promise.all([
      this.prisma.replacementCase.findMany({
        where, orderBy: { createdAt: 'desc' }, take, skip,
        include: {
          booking: {
            select: {
              seats: true, passenger: { select: { firstName: true } },
              trip: { select: { id: true, originLabel: true, destinationLabel: true, departureAt: true } },
              offers: { select: { id: true, status: true, tripId: true } },
              payments: { select: { status: true, passengerPaysXof: true, refundedXof: true }, orderBy: { createdAt: 'desc' }, take: 1 },
            },
          },
        },
      }),
      this.prisma.replacementCase.count({ where }),
      this.prisma.replacementCase.groupBy({ by: ['status'], _count: true }),
    ]);
    const offerTrips = await this.prisma.trip.findMany({
      where: { id: { in: rows.flatMap((r) => r.booking.offers.map((o) => o.tripId)) } },
      select: { id: true, originLabel: true, destinationLabel: true },
    });
    const routeOf = (t: { originLabel: string; destinationLabel: string } | undefined) => (t ? `${t.originLabel} → ${t.destinationLabel}` : null);
    return {
      total, take, skip,
      summary: Object.fromEntries(byStatus.map((g) => [g.status, g._count])),
      items: rows.map((r) => {
        const payment = r.booking.payments[0] ?? null;
        return {
          id: r.id, bookingId: r.bookingId, tripId: r.tripId, reason: r.reason, cause: r.reason, status: r.status, outcome: r.outcome,
          createdAt: r.createdAt, resolvedAt: r.resolvedAt, newBookingId: r.newBookingId,
          // Noms attendus par le back-office : trajet d'origine, passager (prénom seulement), propositions, montant remboursé.
          route: routeOf(r.booking.trip), departureAt: r.booking.trip.departureAt,
          passenger: { firstName: r.booking.passenger.firstName },
          passengerFirstName: r.booking.passenger.firstName, seats: r.booking.seats, trip: r.booking.trip,
          offers: r.booking.offers.map((o) => ({ id: o.id, status: o.status, route: routeOf(offerTrips.find((t) => t.id === o.tripId)) })),
          offerCounts: { total: r.booking.offers.length, open: r.booking.offers.filter((o) => o.status === 'OFFERED').length },
          refundXof: r.status === 'REFUNDED' && payment ? payment.refundedXof : null,
          payment,
        };
      }),
    };
  }
}
