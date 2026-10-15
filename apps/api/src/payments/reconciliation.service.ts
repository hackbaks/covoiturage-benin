import { BadRequestException, Injectable, Logger, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { RECONCILE_MIN_AGE_MS, STALE_PENDING_PAYMENT_MS, STUCK_PENDING_PAYMENT_MS } from './constants';
import { PaymentsService } from './payments.service';
import { PaymentProvider, ProviderStatus, StatementLine, WebhookInput } from './provider';
import { DiscrepancyKind, FoundDiscrepancy, LedgerOperation, beninDayRange, compareStatement, discrepancyFingerprint } from './reconciliation';
import { SettlementService } from './settlement.service';

export interface DailyReport {
  day: string;
  checked: number;
  discrepancies: number;
  /** Écarts nouveaux (les écarts déjà signalés ne sont pas dupliqués). */
  created: number;
}

/**
 * Rapprochement avec l'opérateur. Principes :
 * 1. un paiement « en cours » n'est jamais déclaré échoué sans avoir interrogé l'opérateur ;
 * 2. un webhook n'est jamais cru sur parole : le statut est relu chez l'opérateur ;
 * 3. un écart n'est jamais corrigé en silence : il est consigné et visible dans le back-office. Seul le débit tardif
 *    (débit confirmé après échec déclaré) est remboursé automatiquement, avec trace (AUTO_HANDLED).
 */
@Injectable()
export class ReconciliationService {
  private readonly logger = new Logger(ReconciliationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly provider: PaymentProvider,
    private readonly payments: PaymentsService,
    private readonly settlement: SettlementService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------- paiements en cours

  /**
   * Interroge l'opérateur sur les paiements restés PENDING. Renvoie les identifiants à laisser tels quels (opérateur
   * en attente, injoignable, ou sans trace trop récente) : `SettlementService.failStalePayments` ne doit pas y toucher.
   */
  async reconcilePending(now = new Date(), minAgeMs = RECONCILE_MIN_AGE_MS): Promise<Set<string>> {
    const keep = new Set<string>();
    const pending = await this.prisma.payment.findMany({
      where: { status: 'PENDING', createdAt: { lt: new Date(now.getTime() - minAgeMs) } },
      orderBy: { createdAt: 'asc' },
      take: 100,
    });
    for (const p of pending) {
      let status: ProviderStatus;
      try {
        status = await this.provider.getStatus('charge', p.idempotencyKey);
      } catch (e) {
        this.logger.warn(`Statut du paiement ${p.id} indisponible : ${(e as Error).message}`);
        keep.add(p.id);
        continue;
      }
      const age = now.getTime() - p.createdAt.getTime();
      // « Aucune trace » trop tôt : la demande a pu ne pas encore être enregistrée. On attend le délai de péremption.
      if (status.state === 'NOT_FOUND' && age < STALE_PENDING_PAYMENT_MS) {
        keep.add(p.id);
        continue;
      }
      const result = await this.payments.settleCharge(p.id, status, now);
      if (result === 'PENDING') {
        keep.add(p.id);
        if (age > STUCK_PENDING_PAYMENT_MS) {
          await this.report({ kind: 'STUCK_PENDING', paymentId: p.id, providerRef: p.providerRef, ledgerXof: 0, providerXof: p.passengerPaysXof, note: "L'opérateur n'a toujours pas tranché ce débit" });
        }
      }
    }
    return keep;
  }

  // ------------------------------------------------------------------ webhook

  /** Reçoit un évènement de l'opérateur : authentifié, dédoublonné, puis rapproché en relisant le statut. */
  async handleWebhook(input: WebhookInput): Promise<{ result: 'processed' | 'duplicate' | 'ignored'; outcome?: string }> {
    const verified = this.provider.verifyWebhook(input);
    if (!verified.valid) throw new UnauthorizedException(verified.reason);
    const { eventId, kind, reference } = verified.event;

    let event = await this.prisma.providerEvent.findUnique({ where: { provider_eventId: { provider: this.provider.name, eventId } } });
    if (event?.processedAt) return { result: 'duplicate', outcome: event.outcome ?? undefined };
    if (!event) {
      try {
        event = await this.prisma.providerEvent.create({ data: { provider: this.provider.name, eventId, kind, reference } });
      } catch (e) {
        // Deux livraisons simultanées du même évènement : la seconde est un doublon.
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return { result: 'duplicate' };
        throw e;
      }
    }

    let outcome: string;
    try {
      outcome = await this.apply(kind, reference, input.now);
    } catch (e) {
      // Statut illisible : l'évènement reste « non traité » ; l'opérateur réessaiera et le rapprochement périodique prend le relais.
      this.logger.warn(`Webhook ${eventId} : ${(e as Error).message}`);
      throw new ServiceUnavailableException('Statut momentanément illisible chez l’opérateur');
    }
    await this.prisma.providerEvent.update({ where: { id: event.id }, data: { processedAt: input.now, outcome } });
    return { result: outcome === 'UNKNOWN_REFERENCE' ? 'ignored' : 'processed', outcome };
  }

  private async apply(kind: 'charge' | 'refund' | 'payout', reference: string, now: Date): Promise<string> {
    const payment = await this.prisma.payment.findUnique({ where: { id: reference } });
    if (!payment) return 'UNKNOWN_REFERENCE';
    if (kind === 'charge') {
      const status = await this.provider.getStatus('charge', payment.idempotencyKey);
      return this.payments.settleCharge(payment.id, status, now);
    }
    // Remboursement ou reversement : la reprise relit l'état chez l'opérateur (même clé) et conclut.
    if (kind === 'refund') await this.settlement.processRefunds(now, 25, { paymentIds: [payment.id] });
    else await this.settlement.processPayouts(now, 25, { paymentIds: [payment.id] });
    return 'SETTLEMENT_RETRIED';
  }

  // ----------------------------------------------------- rapprochement quotidien

  /**
   * Contrôle d'une journée (heure du Bénin) : relit chez l'opérateur chaque débit, remboursement et reversement
   * enregistré, et compare au relevé quand l'opérateur l'expose par API. Ne corrige rien.
   */
  async runDaily(day: Date, now = new Date()): Promise<DailyReport> {
    const { from, to } = beninDayRange(day);
    const found: FoundDiscrepancy[] = [];
    let checked = 0;

    const payments = await this.prisma.payment.findMany({
      where: { createdAt: { gte: from, lt: to }, status: { not: 'PENDING' } },
      include: { refunds: { where: { status: 'DONE' } }, payout: true },
    });
    const ledgerOps: LedgerOperation[] = [];

    for (const p of payments) {
      checked++;
      const charged = await this.prisma.ledgerEntry.findFirst({
        where: { paymentId: p.id, type: 'PAYMENT' },
        orderBy: { createdAt: 'asc' },
      });
      const chargedXof = charged?.amountXof ?? 0;
      let status: ProviderStatus;
      try {
        status = await this.provider.getStatus('charge', p.idempotencyKey);
      } catch (e) {
        throw new ServiceUnavailableException(`Rapprochement interrompu : opérateur injoignable (${(e as Error).message})`);
      }
      if (charged && status.state !== 'SUCCESS') {
        found.push({ kind: 'LEDGER_WITHOUT_DEBIT', paymentId: p.id, providerRef: p.providerRef, ledgerXof: chargedXof, providerXof: null, note: `Le grand livre enregistre un débit que l'opérateur ne confirme pas (${status.state})` });
      } else if (!charged && status.state === 'SUCCESS') {
        // Débit réel sans écriture : `settleCharge` le rembourse (débit tardif) et le consigne.
        await this.payments.settleCharge(p.id, status, now);
      } else if (charged && status.state === 'SUCCESS') {
        if (status.amountXof !== undefined && status.amountXof !== chargedXof) {
          found.push({ kind: 'AMOUNT_MISMATCH', paymentId: p.id, providerRef: p.providerRef, ledgerXof: chargedXof, providerXof: status.amountXof, note: 'Montant débité différent de celui du grand livre' });
        }
        if (p.providerRef) ledgerOps.push({ kind: 'charge', paymentId: p.id, providerRef: p.providerRef, amountXof: chargedXof });
      }
      for (const r of p.refunds) {
        const s = await this.provider.getStatus('refund', r.id);
        if (s.state !== 'SUCCESS') found.push({ kind: 'REFUND_NOT_CONFIRMED', paymentId: p.id, providerRef: r.providerRef, ledgerXof: r.amountXof, providerXof: null, note: `Remboursement enregistré comme effectué, l'opérateur répond ${s.state}` });
        else if (r.providerRef) ledgerOps.push({ kind: 'refund', paymentId: p.id, providerRef: r.providerRef, amountXof: r.amountXof });
      }
      if (p.payout?.status === 'PAID') {
        const s = await this.provider.getStatus('payout', p.payout.id);
        if (s.state !== 'SUCCESS') found.push({ kind: 'PAYOUT_NOT_CONFIRMED', paymentId: p.id, providerRef: p.payout.providerRef, ledgerXof: p.payout.amountXof, providerXof: null, note: `Reversement enregistré comme payé, l'opérateur répond ${s.state}` });
        else if (p.payout.providerRef) ledgerOps.push({ kind: 'payout', paymentId: p.id, providerRef: p.payout.providerRef, amountXof: p.payout.amountXof });
      }
    }

    const statement = await this.provider.listStatement(day);
    if (statement) found.push(...compareStatement(ledgerOps, statement));

    const created = await this.report(...found);
    return { day: from.toISOString(), checked, discrepancies: found.length, created };
  }

  /** Rapproche un relevé importé (CSV de l'opérateur, déjà décodé) au grand livre de la journée. */
  async importStatement(adminId: string, day: Date, lines: StatementLine[]): Promise<DailyReport> {
    if (!lines.length) throw new BadRequestException('Relevé vide');
    const { from, to } = beninDayRange(day);
    const ledgerOps: LedgerOperation[] = [];
    const charges = await this.prisma.payment.findMany({ where: { heldAt: { gte: from, lt: to }, providerRef: { not: null } } });
    for (const p of charges) {
      const e = await this.prisma.ledgerEntry.findFirst({ where: { paymentId: p.id, type: 'PAYMENT' }, orderBy: { createdAt: 'asc' } });
      ledgerOps.push({ kind: 'charge', paymentId: p.id, providerRef: p.providerRef, amountXof: e?.amountXof ?? p.passengerPaysXof });
    }
    const refunds = await this.prisma.refund.findMany({ where: { status: 'DONE', processedAt: { gte: from, lt: to }, providerRef: { not: null } } });
    refunds.forEach((r) => ledgerOps.push({ kind: 'refund', paymentId: r.paymentId, providerRef: r.providerRef, amountXof: r.amountXof }));
    const payouts = await this.prisma.payout.findMany({ where: { status: 'PAID', paidAt: { gte: from, lt: to }, providerRef: { not: null } } });
    payouts.forEach((o) => ledgerOps.push({ kind: 'payout', paymentId: o.paymentId, providerRef: o.providerRef, amountXof: o.amountXof }));

    const found = compareStatement(ledgerOps, lines);
    const created = await this.report(...found);
    await this.audit.record(adminId, 'FINANCE_RECONCILIATION_IMPORT', undefined, { day: from.toISOString(), lines: lines.length, discrepancies: found.length });
    return { day: from.toISOString(), checked: ledgerOps.length, discrepancies: found.length, created };
  }

  // ------------------------------------------------------------------- écarts

  /** Consigne des écarts sans doublon. Renvoie le nombre d'écarts nouveaux. */
  async report(...items: FoundDiscrepancy[]): Promise<number> {
    let created = 0;
    for (const d of items) {
      const fingerprint = discrepancyFingerprint(d);
      const exists = await this.prisma.reconciliationDiscrepancy.findUnique({ where: { fingerprint } });
      if (exists) continue;
      try {
        await this.prisma.reconciliationDiscrepancy.create({
          data: { fingerprint, kind: d.kind satisfies DiscrepancyKind, paymentId: d.paymentId, providerRef: d.providerRef, ledgerXof: d.ledgerXof, providerXof: d.providerXof, details: { note: d.note } },
        });
        created++;
        this.logger.error(`Écart de rapprochement ${d.kind} (paiement ${d.paymentId ?? '-'}) : ${d.note}`);
      } catch (e) {
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')) throw e;
      }
    }
    return created;
  }

  async list(q: { status?: 'OPEN' | 'AUTO_HANDLED' | 'RESOLVED' | 'IGNORED'; take?: number; skip?: number }) {
    const where = q.status ? { status: q.status } : {};
    const [items, total, open] = await Promise.all([
      this.prisma.reconciliationDiscrepancy.findMany({ where, orderBy: { detectedAt: 'desc' }, take: Math.min(q.take ?? 50, 200), skip: q.skip ?? 0 }),
      this.prisma.reconciliationDiscrepancy.count({ where }),
      this.prisma.reconciliationDiscrepancy.count({ where: { status: 'OPEN' } }),
    ]);
    return { items, total, open };
  }

  /** Clôture d'un écart par la finance : motif obligatoire, journalisé. L'écart reste consultable. */
  async resolve(adminId: string, id: string, status: 'RESOLVED' | 'IGNORED', note: string, now = new Date()) {
    if (note.trim().length < 10) throw new BadRequestException('Motif obligatoire (10 caractères au moins)');
    const row = await this.prisma.reconciliationDiscrepancy.findUnique({ where: { id } });
    if (!row) throw new NotFoundException();
    const res = await this.prisma.reconciliationDiscrepancy.updateMany({
      where: { id, status: { in: ['OPEN', 'AUTO_HANDLED'] } },
      data: { status, resolvedBy: adminId, resolvedAt: now, resolutionNote: note.trim() },
    });
    if (res.count !== 1) throw new BadRequestException('Cet écart est déjà clos');
    await this.audit.record(adminId, 'FINANCE_DISCREPANCY_RESOLVED', { type: 'ReconciliationDiscrepancy', id }, { status, note: note.trim(), kind: row.kind });
    return this.prisma.reconciliationDiscrepancy.findUniqueOrThrow({ where: { id } });
  }
}
