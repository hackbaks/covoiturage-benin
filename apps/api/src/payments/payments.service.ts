import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { responseDeadline } from '../bookings/booking-rules';
import { BookingsService } from '../bookings/bookings.service';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { PaymentMethod, STALE_PENDING_PAYMENT_MS } from './constants';
import { ManualRefundDto, ProcessPaymentDto } from './payments.dto';
import { computeAmounts } from './money';
import { canViewFinance } from './access';
import { maskPhone } from './phone';
import { PaymentProvider, ProviderPendingError, ProviderResult } from './provider';
import { buildQuote } from './quote';
import { queueRefund, releaseHeldPayment } from './settlement-ops';

const IDEMPOTENCY_SCOPE = 'payment';
const KEY_PATTERN = /^[A-Za-z0-9_:.-]{8,128}$/;
const WAIT_STEP_MS = 100;
const WAIT_MAX_MS = 20_000;

export interface PaymentOutcome {
  paymentId: string;
  bookingId: string;
  /** PENDING : le client n'a pas encore confirmé sur son téléphone ; rien n'est tranché, le paiement se règle tout seul (webhook ou rapprochement). */
  status: 'HELD' | 'FAILED' | 'REFUNDED' | 'PENDING';
  bookingStatus: string;
  amounts: { subtotalXof: number; commissionXof: number; passengerPaysXof: number; driverNetXof: number };
  method: string;
  payerPhoneMasked: string | null;
  failureReason: string | null;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type PaymentRow = Prisma.PaymentGetPayload<object>;

function toOutcome(p: PaymentRow, bookingStatus: string): PaymentOutcome {
  return {
    paymentId: p.id,
    bookingId: p.bookingId,
    status: p.status === 'HELD' ? 'HELD' : p.status === 'FAILED' ? 'FAILED' : p.status === 'PENDING' ? 'PENDING' : 'REFUNDED',
    bookingStatus,
    amounts: { subtotalXof: p.subtotalXof, commissionXof: p.commissionXof, passengerPaysXof: p.passengerPaysXof, driverNetXof: p.driverNetXof },
    method: p.method,
    payerPhoneMasked: p.payerPhoneMasked,
    failureReason: p.failureReason,
  };
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: PaymentProvider,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly bookings: BookingsService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ paiement

  /**
   * Paiement d'une réservation. Idempotent : la même clé renvoie toujours la même réponse et ne débite qu'une fois,
   * même avec 20 appels simultanés (la création de la ligne `Payment` à clé unique sert de verrou). Une autre clé sur
   * une réservation déjà payée ou en cours de paiement est refusée (index unique partiel sur les paiements actifs).
   * Après un échec, une NOUVELLE clé permet de réessayer.
   */
  async process(userId: string, key: string | undefined, dto: ProcessPaymentDto, now = new Date()): Promise<PaymentOutcome> {
    if (!key || !KEY_PATTERN.test(key)) {
      throw new BadRequestException("En-tête Idempotency-Key obligatoire (8 à 128 caractères : lettres, chiffres, _ : . -)");
    }
    const replay = await this.findRecord(key, userId);
    if (replay) return replay;

    const booking = await this.prisma.booking.findUnique({ where: { id: dto.bookingId }, include: { trip: true } });
    if (!booking || booking.passengerId !== userId) throw new NotFoundException('Réservation introuvable');
    if (booking.status !== 'AWAITING_PAYMENT') {
      throw new ConflictException(booking.status === 'PENDING' || booking.status === 'ACCEPTED' ? 'Cette réservation est déjà payée' : "Cette réservation n'attend plus de paiement");
    }
    if (booking.expiresAt && booking.expiresAt <= now) throw new ConflictException('Le délai de paiement est dépassé : refaites votre demande');
    if (booking.trip.status !== 'SCHEDULED') throw new ConflictException("Ce trajet n'est plus ouvert aux réservations");

    const amounts = computeAmounts(booking.trip.fareXof ?? 0, booking.seats, await this.settings.commission());
    if (amounts.passengerPaysXof <= 0) throw new ConflictException('Aucun paiement requis pour ce trajet');

    const claimed = await this.claim(userId, key, booking.id, booking.trip.driverId, dto, amounts);
    if (!claimed) return this.awaitOutcome(key, userId);

    const result = await this.charge(claimed, key, dto);
    if ('pending' in result) return this.awaiting(claimed, result.providerRef);
    return result.ok ? this.hold(claimed, booking.trip.departureAt, result.providerRef, now) : this.fail(claimed, result.reason);
  }

  /** Crée la ligne de paiement (verrou d'idempotence). `null` : un autre appel avec la même clé la traite déjà. */
  private async claim(
    userId: string,
    key: string,
    bookingId: string,
    driverId: string,
    dto: ProcessPaymentDto,
    amounts: ReturnType<typeof computeAmounts>,
  ): Promise<PaymentRow | null> {
    try {
      return await this.prisma.payment.create({
        data: {
          bookingId, payerId: userId, driverId, ...amounts, method: dto.method, payerPhoneMasked: maskPhone(dto.phone),
          provider: this.provider.name, idempotencyKey: key,
        },
      });
    } catch (e) {
      if (!(e instanceof Prisma.PrismaClientKnownRequestError) || e.code !== 'P2002') throw e;
      const sameKey = await this.prisma.payment.findUnique({ where: { idempotencyKey: key }, select: { payerId: true } });
      if (sameKey) {
        if (sameKey.payerId !== userId) throw new ConflictException('Clé d’idempotence déjà utilisée');
        return null;
      }
      throw new ConflictException('Un paiement est déjà en cours ou effectué pour cette réservation');
    }
  }

  private async charge(payment: PaymentRow, key: string, dto: ProcessPaymentDto): Promise<ProviderResult | { pending: true; providerRef: string }> {
    try {
      return await this.provider.charge({
        idempotencyKey: key, amountXof: payment.passengerPaysXof, method: dto.method as PaymentMethod, phone: dto.phone, reference: payment.id,
      });
    } catch (e) {
      // Le client n'a pas encore confirmé : surtout pas un échec (il peut encore confirmer et serait débité sans réservation).
      if (e instanceof ProviderPendingError) return { pending: true, providerRef: e.providerRef };
      this.logger.warn(`Paiement ${payment.id} : ${(e as Error).message}`);
      return { ok: false, reason: 'Le service de paiement ne répond pas' };
    }
  }

  /**
   * Débit lancé mais pas encore confirmé par le client. La ligne reste `PENDING` avec sa référence fournisseur ; le règlement vient du
   * webhook ou du rapprochement périodique (`reconcilePending`). Aucune réponse d'idempotence n'est écrite : elle le sera au règlement.
   */
  private async awaiting(payment: PaymentRow, providerRef: string): Promise<PaymentOutcome> {
    const marked = await this.prisma.payment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { providerRef } });
    const current = await this.prisma.payment.findUniqueOrThrow({ where: { id: payment.id } });
    if (marked.count === 1) return toOutcome(current, 'AWAITING_PAYMENT');
    // Réglé entre-temps (webhook arrivé pendant l'enregistrement) : on renvoie l'état réel.
    const booking = await this.prisma.booking.findUnique({ where: { id: current.bookingId }, select: { status: true } });
    return toOutcome(current, booking?.status ?? 'AWAITING_PAYMENT');
  }

  // --------------------------------------------------------- rapprochement

  /**
   * Règle les paiements restés en attente en demandant au fournisseur où ils en sont : confirmé → fonds en séquestre et demande
   * transmise ; refusé → échec ; pas encore de décision → on attend (jamais d'échec par simple écoulement du temps tant que le fournisseur
   * connaît le débit) ; jamais reçu par le fournisseur et plus ancien que le délai → échec (aucun argent n'a pu être pris).
   * Sûr à plusieurs instances et à rejouer : chaque transition ne s'applique que si la ligne est encore `PENDING`.
   */
  async reconcilePending(now = new Date()): Promise<{ held: number; failed: number; waiting: number }> {
    const stale = new Date(now.getTime() - STALE_PENDING_PAYMENT_MS);
    const rows = await this.prisma.payment.findMany({
      where: { status: 'PENDING', OR: [{ providerRef: { not: null } }, { createdAt: { lt: stale } }] },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    const totals = { held: 0, failed: 0, waiting: 0 };
    for (const row of rows) totals[await this.reconcileRow(row, now)]++;
    return totals;
  }

  /** Webhook : règle le paiement dont la référence fournisseur est donnée (rien si elle est inconnue ou déjà réglée). */
  async reconcileByProviderRef(providerRef: string, now = new Date()): Promise<'held' | 'failed' | 'waiting' | 'unknown'> {
    const row = await this.prisma.payment.findFirst({ where: { providerRef, status: 'PENDING' } });
    return row ? this.reconcileRow(row, now) : 'unknown';
  }

  private async reconcileRow(row: PaymentRow, now: Date): Promise<'held' | 'failed' | 'waiting'> {
    try {
      const state = await this.provider.reconcileCharge(row.idempotencyKey, row.providerRef);
      if (state.status === 'ok') {
        const booking = await this.prisma.booking.findUniqueOrThrow({ where: { id: row.bookingId }, select: { trip: { select: { departureAt: true } } } });
        const outcome = await this.hold(row, booking.trip.departureAt, state.providerRef ?? row.providerRef ?? row.id, now);
        return outcome.status === 'HELD' || outcome.status === 'REFUNDED' ? 'held' : 'waiting';
      }
      if (state.status === 'failed') {
        await this.fail(row, 'Paiement refusé ou annulé');
        return 'failed';
      }
      if (state.status === 'absent' && row.createdAt.getTime() < now.getTime() - STALE_PENDING_PAYMENT_MS) {
        await this.fail(row, 'Délai de traitement dépassé');
        return 'failed';
      }
      if (state.status === 'pending' && now.getTime() - row.createdAt.getTime() > 2 * 3_600_000) {
        this.logger.error(`Paiement ${row.id} sans décision du fournisseur depuis plus de 2 h : vérification manuelle nécessaire (référence ${row.providerRef ?? 'inconnue'})`);
      }
      return 'waiting';
    } catch (e) {
      this.logger.warn(`Rapprochement du paiement ${row.id} : ${(e as Error).message}`);
      return 'waiting';
    }
  }

  /** Débit réussi : fonds en séquestre, réservation transmise au conducteur — le tout dans une seule transaction. */
  private async hold(payment: PaymentRow, departureAt: Date, providerRef: string, now: Date): Promise<PaymentOutcome> {
    const delay = await this.settings.bookingResponseHours();
    const outcome = await this.prisma.$transaction(async (tx) => {
      const held = await tx.payment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'HELD', heldAt: now, providerRef } });
      if (held.count !== 1) {
        // Interrompu entre-temps (paiement déclaré périmé) : situation à rapprocher avec le fournisseur, voir docs/PAIEMENTS.md.
        this.logger.error(`Paiement ${payment.id} débité mais plus en attente : rapprochement manuel nécessaire`);
        const current = await tx.payment.findUniqueOrThrow({ where: { id: payment.id } });
        return toOutcome(current, 'AWAITING_PAYMENT');
      }
      await tx.ledgerEntry.create({ data: { paymentId: payment.id, userId: payment.payerId, type: 'PAYMENT', amountXof: payment.passengerPaysXof } });
      const booking = await tx.booking.updateMany({
        where: { id: payment.bookingId, status: 'AWAITING_PAYMENT' },
        data: { status: 'PENDING', expiresAt: responseDeadline(now, departureAt, delay) },
      });
      let result: PaymentOutcome;
      if (booking.count === 1) {
        result = toOutcome({ ...payment, status: 'HELD' }, 'PENDING');
      } else {
        // La réservation a expiré ou été annulée pendant le débit : remboursement intégral aussitôt mis en file.
        await queueRefund(tx, { paymentId: payment.id, amountXof: payment.passengerPaysXof, reason: 'BOOKING_NO_LONGER_AWAITING_PAYMENT' }, { now });
        result = { ...toOutcome({ ...payment, status: 'REFUNDED' }, 'EXPIRED'), failureReason: "La réservation n'était plus ouverte : vous serez remboursé" };
      }
      await tx.idempotencyRecord.create({ data: { scope: IDEMPOTENCY_SCOPE, key: payment.idempotencyKey, userId: payment.payerId, response: result as never } });
      return result;
    });

    if (outcome.status === 'HELD' && outcome.bookingStatus === 'PENDING') {
      await this.notifications.enqueue(payment.payerId, 'PAYMENT_CONFIRMED', { amountXof: payment.passengerPaysXof, paymentId: payment.id, bookingId: payment.bookingId }, `payment-confirmed:${payment.id}`);
      try {
        await this.bookings.announceRequest(payment.bookingId, now);
      } catch (e) {
        this.logger.error(`Annonce au conducteur de la réservation ${payment.bookingId} : ${(e as Error).message}`);
      }
    }
    return outcome;
  }

  private async fail(payment: PaymentRow, reason: string): Promise<PaymentOutcome> {
    const outcome = await this.prisma.$transaction(async (tx) => {
      const res = await tx.payment.updateMany({ where: { id: payment.id, status: 'PENDING' }, data: { status: 'FAILED', failureReason: reason } });
      const result = toOutcome({ ...payment, status: 'FAILED', failureReason: reason }, 'AWAITING_PAYMENT');
      if (res.count === 1) {
        await tx.idempotencyRecord.createMany({
          data: [{ scope: IDEMPOTENCY_SCOPE, key: payment.idempotencyKey, userId: payment.payerId, response: result as never }],
          skipDuplicates: true,
        });
      }
      return result;
    });
    await this.notifications.enqueue(payment.payerId, 'PAYMENT_FAILED', { reason, paymentId: payment.id, bookingId: payment.bookingId }, `payment-failed:${payment.id}`);
    return outcome;
  }

  private async findRecord(key: string, userId: string): Promise<PaymentOutcome | null> {
    const record = await this.prisma.idempotencyRecord.findUnique({ where: { scope_key: { scope: IDEMPOTENCY_SCOPE, key } } });
    if (!record) return null;
    if (record.userId !== userId) throw new ConflictException('Clé d’idempotence déjà utilisée');
    return record.response as unknown as PaymentOutcome;
  }

  /** Un autre appel traite cette clé : on attend son résultat au lieu de débiter une seconde fois. */
  private async awaitOutcome(key: string, userId: string): Promise<PaymentOutcome> {
    for (let waited = 0; waited < WAIT_MAX_MS; waited += WAIT_STEP_MS) {
      const done = await this.findRecord(key, userId);
      if (done) return done;
      // Débit déjà lancé et en attente de confirmation du client : on le dit tout de suite, sans attendre un règlement qui peut tarder.
      const waiting = await this.prisma.payment.findFirst({ where: { idempotencyKey: key, payerId: userId, status: 'PENDING', providerRef: { not: null } } });
      if (waiting) return toOutcome(waiting, 'AWAITING_PAYMENT');
      await sleep(WAIT_STEP_MS);
    }
    throw new ConflictException('Paiement en cours de traitement : réessayez avec la même clé dans un instant');
  }

  // ---------------------------------------------------------------- lecture

  /** Paiement visible du payeur, du conducteur concerné et des administrateurs financiers ou du support. */
  async get(userId: string, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        refunds: { select: { id: true, amountXof: true, status: true, reason: true, createdAt: true, processedAt: true }, orderBy: { createdAt: 'asc' } },
        payout: { select: { id: true, amountXof: true, status: true, scheduledFor: true, paidAt: true } },
        booking: { select: { id: true, seats: true, status: true, trip: { select: { id: true, originLabel: true, destinationLabel: true, departureAt: true, fareXof: true } } } },
      },
    });
    if (!payment) throw new NotFoundException();
    const isPayer = payment.payerId === userId;
    const isDriver = payment.driverId === userId;
    if (!isPayer && !isDriver && !(await canViewFinance(this.prisma, userId))) throw new NotFoundException();

    // Le numéro (même masqué) et la référence fournisseur ne sont communiqués qu'au payeur et à la finance ;
    // la clé d'idempotence n'est jamais exposée.
    const shared: Omit<typeof payment, 'idempotencyKey'> & { idempotencyKey?: string } = { ...payment };
    delete shared.idempotencyKey;
    if (!isDriver || isPayer) return shared;
    const forDriver: Partial<typeof shared> = { ...shared };
    delete forDriver.payerPhoneMasked;
    delete forDriver.providerRef;
    return forDriver;
  }

  async quote(tripId: string, seats: number) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId }, select: { id: true, fareXof: true, status: true, seatsAvailable: true } });
    if (!trip || trip.status === 'DRAFT') throw new NotFoundException('Trajet introuvable');
    const [commission, cancellation, enabled] = await Promise.all([this.settings.commission(), this.settings.cancellationPolicy(), this.settings.paymentsEnabled()]);
    return { tripId: trip.id, seatsAvailable: trip.seatsAvailable, ...buildQuote({ priceXof: trip.fareXof, seats, paymentsEnabled: enabled }, commission, cancellation) };
  }

  // -------------------------------------------------------- actions financières

  /** Remboursement manuel (finance) d'un paiement dont les fonds sont encore en séquestre ou en litige. */
  async refundManually(adminId: string, paymentId: string, dto: ManualRefundDto, now = new Date()) {
    const payment = await this.prisma.payment.findUnique({ where: { id: paymentId } });
    if (!payment) throw new NotFoundException();
    if (payment.status !== 'HELD' && payment.status !== 'DISPUTED') {
      throw new ConflictException('Seuls les fonds encore en séquestre peuvent être remboursés manuellement');
    }
    const remaining = payment.passengerPaysXof - payment.refundedXof;
    const amountXof = dto.amountXof ?? remaining;
    if (amountXof > remaining) throw new BadRequestException(`Le remboursement ne peut pas dépasser ${remaining} FCFA`);

    const money = { now, commission: await this.settings.commission(), payoutDelayHours: await this.settings.payoutDelayHours() };
    const queued = await this.prisma.$transaction((tx) => queueRefund(tx, { paymentId, amountXof, reason: `ADMIN: ${dto.reason}` }, money));
    if (!queued) throw new ConflictException('Ce paiement vient d’être modifié : réessayez');
    await this.audit.record(adminId, 'FINANCE_REFUND_MANUAL', { type: 'Payment', id: paymentId }, { amountXof, reason: dto.reason });
    return queued;
  }

  /** Litige : gèle les fonds (séquestre) ou le reversement programmé, jusqu'à décision. */
  async freezePayout(adminId: string | null, paymentId: string, reason: string, context: Record<string, string> = {}) {
    const result = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { payout: true } });
      if (!payment) throw new NotFoundException();
      if (payment.status === 'HELD') {
        const res = await tx.payment.updateMany({ where: { id: paymentId, status: 'HELD' }, data: { status: 'DISPUTED' } });
        if (res.count !== 1) throw new ConflictException('Ce paiement vient d’être modifié : réessayez');
        return { paymentStatus: 'DISPUTED', payoutStatus: null, driverId: payment.driverId };
      }
      if (payment.status === 'RELEASED' && payment.payout?.status === 'PENDING') {
        const res = await tx.payout.updateMany({ where: { id: payment.payout.id, status: 'PENDING' }, data: { status: 'FROZEN', frozenReason: reason } });
        if (res.count !== 1) throw new ConflictException('Le reversement est déjà en cours de traitement');
        return { paymentStatus: payment.status, payoutStatus: 'FROZEN', driverId: payment.driverId };
      }
      if (payment.status === 'DISPUTED' || payment.payout?.status === 'FROZEN') {
        return { paymentStatus: payment.status, payoutStatus: payment.payout?.status ?? null, driverId: null };
      }
      throw new ConflictException('Aucun fonds ni reversement à geler pour ce paiement');
    });
    await this.audit.record(adminId, 'FINANCE_PAYOUT_FROZEN', { type: 'Payment', id: paymentId }, { reason, ...context });
    if (result.driverId) await this.notifications.enqueue(result.driverId, 'PAYMENT_DISPUTED', { paymentId }, `payment-disputed:${paymentId}`);
    return { paymentStatus: result.paymentStatus, payoutStatus: result.payoutStatus };
  }

  /**
   * Fin du litige en faveur du conducteur : les fonds en litige sont libérés (trajet réalisé) ou replacés en séquestre
   * (trajet pas encore terminé) ; un reversement gelé redevient exécutable.
   */
  async releaseDispute(adminId: string, paymentId: string, now = new Date()) {
    const payoutDelayHours = await this.settings.payoutDelayHours();
    const result = await this.prisma.$transaction(async (tx) => {
      const payment = await tx.payment.findUnique({ where: { id: paymentId }, include: { payout: true, booking: { select: { trip: { select: { status: true } } } } } });
      if (!payment) throw new NotFoundException();
      if (payment.status === 'DISPUTED') {
        if (payment.booking.trip.status === 'COMPLETED') {
          await releaseHeldPayment(tx, paymentId, { now, payoutDelayHours }, 'DISPUTED');
          return { paymentStatus: 'RELEASED', payoutStatus: 'PENDING' };
        }
        const res = await tx.payment.updateMany({ where: { id: paymentId, status: 'DISPUTED' }, data: { status: 'HELD' } });
        if (res.count !== 1) throw new ConflictException('Ce paiement vient d’être modifié : réessayez');
        return { paymentStatus: 'HELD', payoutStatus: null };
      }
      if (payment.payout?.status === 'FROZEN') {
        await tx.payout.updateMany({ where: { id: payment.payout.id, status: 'FROZEN' }, data: { status: 'PENDING', frozenReason: null, scheduledFor: now } });
        return { paymentStatus: payment.status, payoutStatus: 'PENDING' };
      }
      throw new ConflictException('Aucun litige à lever sur ce paiement');
    });
    await this.audit.record(adminId, 'FINANCE_DISPUTE_RELEASED', { type: 'Payment', id: paymentId }, result);
    return result;
  }
}
