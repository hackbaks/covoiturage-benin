import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_SETTLEMENT_ATTEMPTS, PaymentMethod, STALE_PENDING_PAYMENT_MS, settlementRetryDelayMs } from './constants';
import { payoutViolation } from './payout-guard';
import { PaymentProvider, ProviderResult, isPending } from './provider';

const TX_OPTIONS = { timeout: 30_000, maxWait: 10_000 } as const;
const iso = (d: Date) => d.toISOString();

/** Restreint un traitement à certains paiements (reprise ciblée par la finance, tests). */
export interface Scope {
  paymentIds?: string[];
}

/**
 * Exécution asynchrone des mouvements d'argent : remboursements aux passagers et reversements aux conducteurs.
 * Chaque traitement verrouille sa ligne (FOR UPDATE SKIP LOCKED) pendant l'appel au fournisseur : deux instances
 * ne traitent jamais la même ligne, et un gel de reversement (litige) attend la fin d'un reversement en cours au lieu
 * de le croiser. Les appels au fournisseur portent l'identifiant de la ligne comme clé d'idempotence : une reprise
 * après une panne ne peut pas payer deux fois.
 */
@Injectable()
export class SettlementService {
  private readonly logger = new Logger(SettlementService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: PaymentProvider,
    private readonly notifications: NotificationsService,
  ) {}

  // ------------------------------------------------------------ remboursements

  /** Traite les remboursements en attente ou à reprendre après un échec. */
  async processRefunds(now = new Date(), limit = 25, scope: Scope = {}): Promise<{ done: number; failed: number }> {
    const due = await this.prisma.refund.findMany({
      where: {
        ...(scope.paymentIds ? { paymentId: { in: scope.paymentIds } } : {}),
        status: { in: ['PENDING', 'FAILED'] },
        attempts: { lt: MAX_SETTLEMENT_ATTEMPTS },
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
      },
      orderBy: { createdAt: 'asc' },
      take: limit,
      select: { id: true },
    });
    const total = { done: 0, failed: 0 };
    for (const { id } of due) {
      try {
        const outcome = await this.refundOne(id, now);
        if (outcome === 'DONE') total.done++;
        if (outcome === 'FAILED') total.failed++;
      } catch (e) {
        this.logger.error(`Remboursement ${id} : ${(e as Error).message}`);
      }
    }
    return total;
  }

  private async refundOne(refundId: string, now: Date): Promise<'DONE' | 'FAILED' | 'SKIPPED'> {
    const notify: { userId: string; amountXof: number; paymentId: string }[] = [];
    const outcome = await this.prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT id FROM "Refund"
        WHERE id = ${refundId} AND status IN ('PENDING','FAILED') AND attempts < ${MAX_SETTLEMENT_ATTEMPTS}
          AND ("lockedUntil" IS NULL OR "lockedUntil" <= (${iso(now)}::timestamptz AT TIME ZONE 'UTC'))
        FOR UPDATE SKIP LOCKED`);
      if (!locked.length) return 'SKIPPED' as const;

      const refund = await tx.refund.findUniqueOrThrow({ where: { id: refundId }, include: { payment: true } });
      const attempts = refund.attempts + 1;
      const result = await this.safely(() =>
        this.provider.refund({
          idempotencyKey: refund.id,
          providerRef: refund.payment.providerRef,
          amountXof: refund.amountXof,
          method: refund.payment.method as PaymentMethod,
          reference: refund.paymentId,
          chargeIdempotencyKey: refund.payment.idempotencyKey,
        }),
      );
      if (isPending(result)) {
        // L'opérateur n'a pas encore tranché : ni échec ni nouvelle tentative comptée, on relira l'état dans une minute.
        await tx.refund.update({ where: { id: refundId }, data: { lockedUntil: new Date(now.getTime() + 60_000) } });
        return 'SKIPPED' as const;
      }
      if (!result.ok) {
        await tx.refund.update({
          where: { id: refundId },
          data: { status: 'FAILED', attempts, processedAt: now, lockedUntil: new Date(now.getTime() + settlementRetryDelayMs(attempts)) },
        });
        return 'FAILED' as const;
      }
      await tx.refund.update({
        where: { id: refundId },
        data: { status: 'DONE', attempts, processedAt: now, providerRef: result.providerRef, lockedUntil: null },
      });
      await tx.ledgerEntry.create({
        data: { paymentId: refund.paymentId, userId: refund.payment.payerId, type: 'REFUND', amountXof: refund.amountXof, metadata: { reason: refund.reason } },
      });
      notify.push({ userId: refund.payment.payerId, amountXof: refund.amountXof, paymentId: refund.paymentId });
      return 'DONE' as const;
    }, TX_OPTIONS);

    for (const n of notify) {
      await this.notifications.enqueue(n.userId, 'REFUND_DONE', { amountXof: n.amountXof, paymentId: n.paymentId }, `refund-done:${refundId}`);
    }
    return outcome;
  }

  // -------------------------------------------------------------- reversements

  /** Exécute les reversements échus. Un reversement gelé (FROZEN) n'est jamais traité. */
  async processPayouts(now = new Date(), limit = 25, scope: Scope = {}): Promise<{ paid: number; failed: number }> {
    const due = await this.prisma.payout.findMany({
      where: {
        ...(scope.paymentIds ? { paymentId: { in: scope.paymentIds } } : {}),
        status: 'PENDING',
        scheduledFor: { lte: now },
        attempts: { lt: MAX_SETTLEMENT_ATTEMPTS },
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
      },
      orderBy: { scheduledFor: 'asc' },
      take: limit,
      select: { id: true },
    });
    const total = { paid: 0, failed: 0 };
    for (const { id } of due) {
      try {
        const outcome = await this.payOne(id, now);
        if (outcome === 'PAID') total.paid++;
        if (outcome === 'FAILED') total.failed++;
      } catch (e) {
        this.logger.error(`Reversement ${id} : ${(e as Error).message}`);
      }
    }
    return total;
  }

  private async payOne(payoutId: string, now: Date): Promise<'PAID' | 'FAILED' | 'SKIPPED'> {
    const notify: { userId: string; amountXof: number; paymentId: string }[] = [];
    const notifyAccount: string[] = [];
    const outcome = await this.prisma.$transaction(async (tx) => {
      // Verrou de ligne + condition d'état : un gel concurrent ou une autre instance font sauter le traitement.
      const locked = await tx.$queryRaw<{ id: string }[]>(Prisma.sql`
        SELECT id FROM "Payout"
        WHERE id = ${payoutId} AND status = 'PENDING' AND attempts < ${MAX_SETTLEMENT_ATTEMPTS}
          AND "scheduledFor" <= (${iso(now)}::timestamptz AT TIME ZONE 'UTC')
          AND ("lockedUntil" IS NULL OR "lockedUntil" <= (${iso(now)}::timestamptz AT TIME ZONE 'UTC'))
        FOR UPDATE SKIP LOCKED`);
      if (!locked.length) return 'SKIPPED' as const;

      const payout = await tx.payout.findUniqueOrThrow({ where: { id: payoutId }, include: { payment: true } });
      const attempts = payout.attempts + 1;
      const paid = await tx.payout.aggregate({
        where: { paymentId: payout.paymentId, status: 'PAID', id: { not: payoutId } },
        _sum: { amountXof: true },
      });
      // Jamais plus que ce qui a été collecté (spécification 14.4) : sinon abandon définitif et alerte dans les journaux.
      const violation = payoutViolation(payout.amountXof, paid._sum.amountXof ?? 0, payout.payment);
      if (violation) {
        this.logger.error(`Reversement ${payoutId} refusé : ${violation}`);
        await tx.payout.update({ where: { id: payoutId }, data: { status: 'FAILED', attempts, frozenReason: violation } });
        return 'FAILED' as const;
      }
      const phone = await this.payoutPhone(tx, payout.driverId);
      const hold = phone ? await this.payoutHold(tx, payout.driverId, now) : null;
      if (hold) {
        // Numéro de reversement récemment remplacé : délai de carence, les fonds attendent la fin de la période de sécurité.
        await tx.payout.update({ where: { id: payoutId }, data: { lockedUntil: hold } });
        return 'SKIPPED' as const;
      }
      if (!phone) {
        // Pas de numéro de reversement vérifié : les fonds attendent (rien n'est versé à un numéro non vérifié), le conducteur est prévenu.
        await tx.payout.update({ where: { id: payoutId }, data: { lockedUntil: new Date(now.getTime() + 6 * 3_600_000) } });
        notifyAccount.push(payout.driverId);
        return 'SKIPPED' as const;
      }
      const result = await this.safely(() =>
        this.provider.payout({ idempotencyKey: payout.id, amountXof: payout.amountXof, phone, reference: payout.paymentId }),
      );
      if (isPending(result)) {
        await tx.payout.update({ where: { id: payoutId }, data: { lockedUntil: new Date(now.getTime() + 60_000) } });
        return 'SKIPPED' as const;
      }
      if (!result.ok) {
        const giveUp = attempts >= MAX_SETTLEMENT_ATTEMPTS;
        await tx.payout.update({
          where: { id: payoutId },
          data: {
            attempts,
            status: giveUp ? 'FAILED' : 'PENDING',
            frozenReason: giveUp ? result.reason : null,
            lockedUntil: new Date(now.getTime() + settlementRetryDelayMs(attempts)),
          },
        });
        return 'FAILED' as const;
      }
      await tx.payout.update({
        where: { id: payoutId },
        data: { status: 'PAID', attempts, paidAt: now, providerRef: result.providerRef, lockedUntil: null },
      });
      await tx.ledgerEntry.create({
        data: { paymentId: payout.paymentId, userId: payout.driverId, type: 'PAYOUT', amountXof: payout.amountXof, metadata: { payoutId } },
      });
      notify.push({ userId: payout.driverId, amountXof: payout.amountXof, paymentId: payout.paymentId });
      return 'PAID' as const;
    }, TX_OPTIONS);

    for (const n of notify) {
      await this.notifications.enqueue(n.userId, 'PAYOUT_RECEIVED', { amountXof: n.amountXof, paymentId: n.paymentId }, `payout-received:${payoutId}`);
    }
    for (const userId of notifyAccount) {
      await this.notifications.enqueue(userId, 'PAYOUT_ACCOUNT_REQUIRED', { payoutId }, `payout-account-required:${payoutId}`);
    }
    return outcome;
  }

  /** Fin du délai de carence du compte de reversement, s'il court encore. */
  private async payoutHold(tx: Prisma.TransactionClient, driverId: string, now: Date): Promise<Date | null> {
    const account = await tx.payoutAccount.findUnique({ where: { userId: driverId }, select: { holdUntil: true } });
    return account?.holdUntil && account.holdUntil > now ? account.holdUntil : null;
  }

  /**
   * Numéro à créditer. Avec un connecteur réel : uniquement le numéro de reversement DÉDIÉ et VÉRIFIÉ du conducteur.
   * Avec le simulateur (développement) : repli sur le numéro de connexion, pour garder les parcours de démonstration.
   */
  private async payoutPhone(tx: Prisma.TransactionClient, driverId: string): Promise<string | null> {
    const account = await tx.payoutAccount.findUnique({ where: { userId: driverId } });
    if (account?.verifiedAt) return account.phone;
    if (this.provider.name !== 'stub') return null;
    return (await tx.user.findUniqueOrThrow({ where: { id: driverId }, select: { phone: true } })).phone;
  }

  // ------------------------------------------------------------------ reprise

  /**
   * Un paiement resté « en cours » trop longtemps (serveur interrompu pendant l'appel) passe à FAILED pour que le
   * passager puisse réessayer. `keep` : paiements que l'opérateur dit encore en attente ou qu'il n'a pas pu interroger,
   * qu'il ne faut surtout pas échouer (`ReconciliationService.reconcilePending` les fournit) : un client débité resterait
   * sans réservation.
   */
  async failStalePayments(now = new Date(), keep: ReadonlySet<string> = new Set()): Promise<number> {
    const stale = await this.prisma.payment.findMany({
      where: { status: 'PENDING', id: { notIn: [...keep] }, createdAt: { lt: new Date(now.getTime() - STALE_PENDING_PAYMENT_MS) } },
      select: { id: true, payerId: true, bookingId: true, idempotencyKey: true },
      take: 100,
    });
    let failed = 0;
    for (const p of stale) {
      const response = { paymentId: p.id, bookingId: p.bookingId, status: 'FAILED', failureReason: 'Délai de traitement dépassé', bookingStatus: 'AWAITING_PAYMENT' };
      const done = await this.prisma.$transaction(async (tx) => {
        const res = await tx.payment.updateMany({ where: { id: p.id, status: 'PENDING' }, data: { status: 'FAILED', failureReason: response.failureReason } });
        if (res.count !== 1) return false;
        await tx.idempotencyRecord.createMany({ data: [{ scope: 'payment', key: p.idempotencyKey, userId: p.payerId, response }], skipDuplicates: true });
        return true;
      });
      if (done) {
        failed++;
        await this.notifications.enqueue(p.payerId, 'PAYMENT_FAILED', { reason: response.failureReason, paymentId: p.id }, `payment-failed:${p.id}`);
      }
    }
    return failed;
  }

  /** Une exception du fournisseur signifie « résultat inconnu » : traitée comme un échec, reprise avec la même clé. */
  private async safely(call: () => Promise<ProviderResult>): Promise<ProviderResult> {
    try {
      return await call();
    } catch (e) {
      this.logger.warn(`Fournisseur de paiement : ${(e as Error).message}`);
      return { ok: false, reason: 'Le service de paiement ne répond pas' };
    }
  }
}
