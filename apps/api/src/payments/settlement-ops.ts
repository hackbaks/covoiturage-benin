import { Prisma } from '@prisma/client';
import { CancellationTerms, CommissionPolicy, canPaymentTransition, refundAmountOnCancel, splitPenalty } from './money';

type Db = Prisma.TransactionClient;

/** Contexte des opérations d'argent. `commission` et `payoutDelayHours` ne servent qu'aux remboursements partiels. */
export interface MoneyContext {
  now: Date;
  commission?: CommissionPolicy;
  payoutDelayHours?: number;
}

export interface QueuedRefund {
  paymentId: string;
  /** Absent quand la pénalité couvre tout le montant payé : rien à rembourser. */
  refundId: string | null;
  refundXof: number;
  /** Part conservée (pénalité d'annulation) et ce qui en revient au conducteur. */
  penaltyXof: number;
  driverXof: number;
}

const FUNDS_IN_ESCROW = ['HELD', 'DISPUTED'] as const;

export function addHours(date: Date, hours: number): Date {
  return new Date(date.getTime() + hours * 3_600_000);
}

/**
 * Met un remboursement en file pour un paiement dont les fonds sont encore en séquestre. Tout se passe dans la
 * transaction de l'appelant, avec une garde atomique sur l'état du paiement : si deux acteurs annulent en même temps,
 * un seul remboursement est créé. Le versement effectif au passager est fait ensuite par `SettlementService`.
 * Un remboursement partiel conserve la différence : pénalité répartie entre conducteur et plateforme (`splitPenalty`).
 */
export async function queueRefund(
  tx: Db,
  input: { paymentId: string; amountXof: number; reason: string; allowZero?: boolean },
  ctx: MoneyContext,
): Promise<QueuedRefund | null> {
  const payment = await tx.payment.findUnique({ where: { id: input.paymentId } });
  if (!payment || !(FUNDS_IN_ESCROW as readonly string[]).includes(payment.status)) return null;

  const remaining = payment.passengerPaysXof - payment.refundedXof;
  const refundXof = Math.min(Math.max(0, Math.floor(input.amountXof)), remaining);
  if (refundXof < 0 || (refundXof === 0 && !input.allowZero)) return null;
  const next = refundXof === remaining ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
  if (!canPaymentTransition(payment.status, next)) return null;

  const guard = await tx.payment.updateMany({
    where: { id: payment.id, status: payment.status },
    data: { status: next, refundedXof: { increment: refundXof } },
  });
  if (guard.count !== 1) return null;

  const refund = refundXof > 0 ? await tx.refund.create({ data: { paymentId: payment.id, amountXof: refundXof, reason: input.reason } }) : null;
  const penaltyXof = remaining - refundXof;
  let driverXof = 0;
  if (penaltyXof > 0) {
    if (!ctx.commission || ctx.payoutDelayHours === undefined) throw new Error('Politique de commission requise pour une pénalité');
    const split = splitPenalty(penaltyXof, ctx.commission);
    driverXof = split.driverXof;
    await tx.ledgerEntry.create({
      data: { paymentId: payment.id, userId: payment.driverId, type: 'PENALTY', amountXof: penaltyXof, metadata: { reason: input.reason } },
    });
    if (split.platformXof > 0) {
      await tx.ledgerEntry.create({ data: { paymentId: payment.id, type: 'COMMISSION', amountXof: split.platformXof, metadata: { on: 'PENALTY' } } });
    }
    if (driverXof > 0) {
      await tx.payout.create({
        data: { paymentId: payment.id, driverId: payment.driverId, amountXof: driverXof, scheduledFor: addHours(ctx.now, ctx.payoutDelayHours) },
      });
    }
  }
  return { paymentId: payment.id, refundId: refund?.id ?? null, refundXof, penaltyXof, driverXof };
}

/** Paiement d'une réservation dont les fonds sont encore en séquestre (celui que rembourse une annulation), s'il y en a un. */
export function findEscrowPayment(db: Db, bookingId: string) {
  return db.payment.findFirst({ where: { bookingId, status: { in: [...FUNDS_IN_ESCROW] } } });
}

/** Montant que rembourserait l'annulation d'un paiement en séquestre : intégral sans conditions, sinon selon le barème. */
export function cancellationRefundXof(payment: { passengerPaysXof: number; refundedXof: number }, terms?: CancellationTerms): number {
  return refundAmountOnCancel(payment.passengerPaysXof - payment.refundedXof, terms);
}

/**
 * Aperçu : ce que rembourserait MAINTENANT l'annulation de la réservation, sans rien modifier. Même recherche du paiement
 * et même calcul que `refundBookingFunds` ; `null` quand aucun paiement n'est retenu en séquestre.
 */
export async function previewBookingRefund(db: Db, bookingId: string, terms?: CancellationTerms): Promise<number | null> {
  const payment = await findEscrowPayment(db, bookingId);
  return payment ? cancellationRefundXof(payment, terms) : null;
}

/**
 * Remboursement du paiement d'une réservation annulée, refusée ou expirée.
 * Sans `terms` : intégral. Avec `terms` : selon le barème d'annulation et les heures restantes avant le départ.
 */
export async function refundBookingFunds(
  tx: Db,
  bookingId: string,
  reason: string,
  ctx: MoneyContext,
  terms?: CancellationTerms,
): Promise<QueuedRefund | null> {
  const payment = await findEscrowPayment(tx, bookingId);
  if (!payment) return null;
  const amountXof = cancellationRefundXof(payment, terms);
  // Avec un barème, un remboursement nul est légitime (pénalité de 100 %) : les fonds sont alors conservés et répartis.
  return queueRefund(tx, { paymentId: payment.id, amountXof, reason, allowZero: !!terms }, ctx);
}

/**
 * Fin de trajet : fonds du séquestre libérés vers un reversement programmé (net du conducteur) et commission
 * enregistrée. Garde atomique HELD -> RELEASED : jamais deux fois. Un paiement en litige (DISPUTED) n'est pas libéré.
 */
export async function releaseHeldPayment(
  tx: Db,
  paymentId: string,
  ctx: { now: Date; payoutDelayHours: number },
  from: 'HELD' | 'DISPUTED' = 'HELD',
): Promise<boolean> {
  const payment = await tx.payment.findUnique({ where: { id: paymentId } });
  if (!payment || payment.status !== from) return false;
  const guard = await tx.payment.updateMany({ where: { id: paymentId, status: from }, data: { status: 'RELEASED', releasedAt: ctx.now } });
  if (guard.count !== 1) return false;
  if (payment.commissionXof > 0) {
    await tx.ledgerEntry.create({ data: { paymentId, type: 'COMMISSION', amountXof: payment.commissionXof, metadata: { on: 'TRIP' } } });
  }
  if (payment.driverNetXof > 0) {
    await tx.payout.create({
      data: { paymentId, driverId: payment.driverId, amountXof: payment.driverNetXof, scheduledFor: addHours(ctx.now, ctx.payoutDelayHours) },
    });
  }
  return true;
}
