import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { toCsv } from '../admin/csv';
import { PrismaService } from '../prisma/prisma.service';
import { canViewFinance } from './access';
import { FinanceAuditQuery, FinanceSummaryQuery, HistoryQuery, HistoryType } from './payments.dto';

export interface HistoryItem {
  type: HistoryType;
  id: string;
  paymentId: string;
  at: Date;
  amountXof: number;
  status: string;
  tripId: string;
  route: string;
  /** Pour un paiement : prix du trajet, commission et net conducteur. */
  priceXof?: number;
  commissionXof?: number;
  driverNetXof?: number;
  reason?: string;
}

export const HISTORY_CSV_COLUMNS = ['date', 'type', 'statut', 'montant_fcfa', 'prix_fcfa', 'commission_fcfa', 'net_conducteur_fcfa', 'trajet', 'motif', 'reference'];
const EXPORT_LIMIT = 5000;
const DEFAULT_SUMMARY_DAYS = 30;

const dateRange = (from?: Date, to?: Date): Prisma.DateTimeFilter | undefined =>
  from || to ? { ...(from ? { gte: from } : {}), ...(to ? { lte: to } : {}) } : undefined;

const STATUSES = {
  PAYMENT: ['PENDING', 'HELD', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'RELEASED', 'DISPUTED'],
  REFUND: ['PENDING', 'DONE', 'FAILED'],
  PAYOUT: ['PENDING', 'PAID', 'FROZEN', 'FAILED'],
} as const;

/** Un filtre de statut ne s'applique qu'aux sources qui connaissent ce statut ; les autres sont exclues. */
function includes(q: { type?: HistoryType; status?: string }, source: HistoryType): boolean {
  if (q.type && q.type !== source) return false;
  return !q.status || (STATUSES[source] as readonly string[]).includes(q.status);
}

const TRIP_SELECT = { id: true, originLabel: true, destinationLabel: true } as const;
const routeOf = (t: { originLabel: string; destinationLabel: string }) => `${t.originLabel} → ${t.destinationLabel}`;

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------- historique

  /** Paiements effectués, remboursements reçus et reversements perçus par l'utilisateur, du plus récent au plus ancien. */
  async history(userId: string, q: HistoryQuery) {
    const take = Math.min(q.take ?? 20, 100);
    const skip = q.skip ?? 0;
    const items = await this.collect(userId, q, skip + take);
    return { items: items.slice(skip, skip + take), take, skip, total: await this.count(userId, q) };
  }

  private async collect(userId: string, q: Pick<HistoryQuery, 'from' | 'to' | 'type' | 'status'>, limit: number): Promise<HistoryItem[]> {
    const createdAt = dateRange(q.from, q.to);
    const want = (t: HistoryType) => includes(q, t);
    const status = q.status as never;

    const [payments, refunds, payouts] = await Promise.all([
      want('PAYMENT')
        ? this.prisma.payment.findMany({
            where: { payerId: userId, ...(createdAt ? { createdAt } : {}), ...(q.status ? { status } : {}) },
            orderBy: { createdAt: 'desc' }, take: limit,
            include: { booking: { select: { trip: { select: TRIP_SELECT } } } },
          })
        : [],
      want('REFUND')
        ? this.prisma.refund.findMany({
            where: { payment: { payerId: userId }, ...(createdAt ? { createdAt } : {}), ...(q.status ? { status } : {}) },
            orderBy: { createdAt: 'desc' }, take: limit,
            include: { payment: { select: { booking: { select: { trip: { select: TRIP_SELECT } } } } } },
          })
        : [],
      want('PAYOUT')
        ? this.prisma.payout.findMany({
            where: { driverId: userId, ...(createdAt ? { createdAt } : {}), ...(q.status ? { status } : {}) },
            orderBy: { createdAt: 'desc' }, take: limit,
            include: { payment: { select: { booking: { select: { trip: { select: TRIP_SELECT } } } } } },
          })
        : [],
    ]);

    const items: HistoryItem[] = [
      ...payments.map((p) => ({
        type: 'PAYMENT' as const, id: p.id, paymentId: p.id, at: p.createdAt, amountXof: p.passengerPaysXof, status: p.status,
        tripId: p.booking.trip.id, route: routeOf(p.booking.trip),
        priceXof: p.subtotalXof, commissionXof: p.commissionXof, driverNetXof: p.driverNetXof,
      })),
      ...refunds.map((r) => ({
        type: 'REFUND' as const, id: r.id, paymentId: r.paymentId, at: r.createdAt, amountXof: r.amountXof, status: r.status,
        tripId: r.payment.booking.trip.id, route: routeOf(r.payment.booking.trip), reason: r.reason,
      })),
      ...payouts.map((o) => ({
        type: 'PAYOUT' as const, id: o.id, paymentId: o.paymentId, at: o.paidAt ?? o.createdAt, amountXof: o.amountXof, status: o.status,
        tripId: o.payment.booking.trip.id, route: routeOf(o.payment.booking.trip),
      })),
    ];
    return items.sort((a, b) => b.at.getTime() - a.at.getTime());
  }

  private async count(userId: string, q: HistoryQuery): Promise<number> {
    const createdAt = dateRange(q.from, q.to);
    const status = q.status as never;
    const want = (t: HistoryType) => includes(q, t);
    const counts = await Promise.all([
      want('PAYMENT') ? this.prisma.payment.count({ where: { payerId: userId, ...(createdAt ? { createdAt } : {}), ...(q.status ? { status } : {}) } }) : 0,
      want('REFUND') ? this.prisma.refund.count({ where: { payment: { payerId: userId }, ...(createdAt ? { createdAt } : {}), ...(q.status ? { status } : {}) } }) : 0,
      want('PAYOUT') ? this.prisma.payout.count({ where: { driverId: userId, ...(createdAt ? { createdAt } : {}), ...(q.status ? { status } : {}) } }) : 0,
    ]);
    return counts.reduce((a, b) => a + b, 0);
  }

  /** Export CSV de l'historique (cellules neutralisées contre l'injection de formules, voir admin/csv.ts). */
  async exportCsv(userId: string, q: { from?: Date; to?: Date; type?: HistoryType; status?: string; format?: string }): Promise<string> {
    if ((q.format ?? 'csv') !== 'csv') throw new BadRequestException('Seul le format CSV est disponible pour le moment');
    const items = await this.collect(userId, q, EXPORT_LIMIT);
    return toCsv(
      HISTORY_CSV_COLUMNS,
      items.slice(0, EXPORT_LIMIT).map((i) => ({
        date: i.at, type: i.type, statut: i.status, montant_fcfa: i.amountXof, prix_fcfa: i.priceXof, commission_fcfa: i.commissionXof,
        net_conducteur_fcfa: i.driverNetXof, trajet: i.route, motif: i.reason, reference: i.id,
      })),
    );
  }

  // ------------------------------------------------------------------ reçu

  /** Reçu JSON d'un paiement effectivement débité : payeur, conducteur concerné ou administrateur financier. */
  async receipt(userId: string, paymentId: string) {
    const p = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        refunds: { where: { status: 'DONE' }, select: { id: true, amountXof: true, processedAt: true, reason: true } },
        payout: { select: { amountXof: true, status: true, paidAt: true } },
        payer: { select: { firstName: true } },
        booking: { select: { seats: true, trip: { select: { id: true, originLabel: true, destinationLabel: true, departureAt: true, fareXof: true, driver: { select: { user: { select: { firstName: true } } } } } } } },
      },
    });
    if (!p || !p.heldAt) throw new NotFoundException();
    if (p.payerId !== userId && p.driverId !== userId && !(await canViewFinance(this.prisma, userId))) throw new NotFoundException();
    const isDriverView = p.driverId === userId && p.payerId !== userId;
    const trip = p.booking.trip;
    const identity = (await this.prisma.setting.findUnique({ where: { key: 'company.identity' } }))?.value as { name?: string; ifu?: string; rccm?: string; address?: string } | null | undefined;
    // Mentions légales de l'exploitant (raison sociale, IFU, RCCM, adresse) : à renseigner par l'équipe une fois la structure immatriculée.
    const issuer = { name: identity?.name ?? null, ifu: identity?.ifu ?? null, rccm: identity?.rccm ?? null, address: identity?.address ?? null, complete: !!(identity?.name && identity?.ifu && identity?.rccm && identity?.address) };
    return {
      receiptNumber: `REC-${p.heldAt.toISOString().slice(0, 7).replace('-', '')}-${p.id.slice(0, 8).toUpperCase()}`,
      issuedAt: p.heldAt,
      paymentId: p.id,
      status: p.status,
      trip: { id: trip.id, from: trip.originLabel, to: trip.destinationLabel, departureAt: trip.departureAt, seats: p.booking.seats, pricePerSeatXof: trip.fareXof ?? 0 },
      passenger: p.payer.firstName,
      driver: trip.driver.user.firstName,
      method: p.method,
      payerPhoneMasked: isDriverView ? null : p.payerPhoneMasked,
      amounts: {
        subtotalXof: p.subtotalXof, commissionXof: p.commissionXof, passengerPaysXof: p.passengerPaysXof, driverNetXof: p.driverNetXof, refundedXof: p.refundedXof,
        // TVA comprise dans la commission (0 si la plateforme n'est pas assujettie) ; les frais d'opérateur sont internes.
        commissionVatXof: p.commissionVatXof, commissionExclVatXof: p.commissionXof - p.commissionVatXof,
      },
      issuer,
      operatorReference: p.providerRef,
      refunds: p.refunds,
      payout: p.payout,
    };
  }

  // --------------------------------------------------------------- audit (admin)

  /** Écritures comptables et journal d'audit financier, avec filtres. La consultation est elle-même journalisée. */
  async auditTrail(adminId: string, q: FinanceAuditQuery) {
    const take = Math.min(q.take ?? 50, 200);
    const skip = q.skip ?? 0;
    const createdAt = dateRange(q.from, q.to);
    const ledgerWhere: Prisma.LedgerEntryWhereInput = {
      ...(q.paymentId ? { paymentId: q.paymentId } : {}),
      ...(q.userId ? { userId: q.userId } : {}),
      ...(q.type ? { type: q.type as never } : {}),
      ...(createdAt ? { createdAt } : {}),
    };
    const auditWhere: Prisma.AuditLogWhereInput = {
      action: { startsWith: 'FINANCE_' },
      ...(q.paymentId ? { targetId: q.paymentId } : {}),
      ...(q.userId ? { actorId: q.userId } : {}),
      ...(createdAt ? { createdAt } : {}),
    };
    const [ledger, ledgerTotal, auditLogs] = await Promise.all([
      this.prisma.ledgerEntry.findMany({ where: ledgerWhere, orderBy: { createdAt: 'desc' }, take, skip }),
      this.prisma.ledgerEntry.count({ where: ledgerWhere }),
      this.prisma.auditLog.findMany({ where: auditWhere, orderBy: { createdAt: 'desc' }, take, skip }),
    ]);
    await this.audit.record(adminId, 'FINANCE_AUDIT_VIEWED', undefined, { paymentId: q.paymentId ?? null, userId: q.userId ?? null });
    return { ledger, ledgerTotal, auditLogs, take, skip };
  }

  // -------------------------------------------------------------- synthèse (admin)

  /** Paiements, commissions, reversements et prix moyens sur une période (30 derniers jours par défaut). */
  async financeSummary(q: FinanceSummaryQuery, now = new Date()) {
    const to = q.to ?? now;
    const from = q.from ?? new Date(to.getTime() - DEFAULT_SUMMARY_DAYS * 86_400_000);
    if (from > to) throw new BadRequestException('La date de début doit précéder la date de fin');
    const range = { gte: from, lte: to };

    const [ledger, payments, payouts, trips, paidAvg, taxes, openDiscrepancies] = await Promise.all([
      this.prisma.ledgerEntry.groupBy({ by: ['type'], where: { createdAt: range }, _sum: { amountXof: true }, _count: true }),
      this.prisma.payment.groupBy({ by: ['status'], where: { createdAt: range }, _sum: { passengerPaysXof: true, commissionXof: true }, _count: true }),
      this.prisma.payout.groupBy({ by: ['status'], where: { createdAt: range }, _sum: { amountXof: true }, _count: true }),
      this.prisma.trip.aggregate({ where: { createdAt: range }, _avg: { fareXof: true }, _count: true }),
      this.prisma.payment.aggregate({ where: { createdAt: range, status: { in: ['HELD', 'RELEASED', 'PARTIALLY_REFUNDED'] } }, _avg: { subtotalXof: true } }),
      this.prisma.payment.aggregate({ where: { heldAt: range }, _sum: { commissionVatXof: true, operatorFeeXof: true } }),
      this.prisma.reconciliationDiscrepancy.count({ where: { status: 'OPEN' } }),
    ]);
    const ledgerTotal = (type: string) => ledger.find((l) => l.type === type)?._sum.amountXof ?? 0;
    return {
      period: { from, to },
      collectedXof: ledgerTotal('PAYMENT'),
      commissionsXof: ledgerTotal('COMMISSION'),
      penaltiesXof: ledgerTotal('PENALTY'),
      refundedXof: ledgerTotal('REFUND'),
      paidOutXof: ledgerTotal('PAYOUT'),
      /** TVA comprise dans les commissions et frais d'opérateur (estimations ou montants rapportés), figés au débit. */
      vatOnCommissionXof: taxes._sum.commissionVatXof ?? 0,
      operatorFeesXof: taxes._sum.operatorFeeXof ?? 0,
      /** Écarts de rapprochement avec l'opérateur à traiter (ils ne sont jamais corrigés en silence). */
      openDiscrepancies,
      payments: payments.map((p) => ({ status: p.status, count: p._count, passengerPaysXof: p._sum.passengerPaysXof ?? 0, commissionXof: p._sum.commissionXof ?? 0 })),
      payouts: payouts.map((p) => ({ status: p.status, count: p._count, amountXof: p._sum.amountXof ?? 0 })),
      prices: {
        tripsPublished: trips._count,
        averageTripPriceXof: Math.round(trips._avg.fareXof ?? 0),
        averagePaidSubtotalXof: Math.round(paidAvg._avg.subtotalXof ?? 0),
      },
    };
  }

  // -------------------------------------------------------- reversements (conducteur)

  /** Reversements du conducteur, avec les montants à venir, gelés et déjà perçus. */
  async payouts(driverId: string, q: { take?: number; skip?: number }) {
    const take = Math.min(q.take ?? 20, 100);
    const skip = q.skip ?? 0;
    const [items, totals] = await Promise.all([
      this.prisma.payout.findMany({
        where: { driverId }, orderBy: { createdAt: 'desc' }, take, skip,
        include: { payment: { select: { subtotalXof: true, commissionXof: true, booking: { select: { trip: { select: TRIP_SELECT } } } } } },
      }),
      this.prisma.payout.groupBy({ by: ['status'], where: { driverId }, _sum: { amountXof: true } }),
    ]);
    const sum = (status: string) => totals.find((t) => t.status === status)?._sum.amountXof ?? 0;
    return {
      upcomingXof: sum('PENDING'),
      frozenXof: sum('FROZEN'),
      paidXof: sum('PAID'),
      items: items.map((o) => ({
        id: o.id, paymentId: o.paymentId, amountXof: o.amountXof, status: o.status, scheduledFor: o.scheduledFor, paidAt: o.paidAt,
        priceXof: o.payment.subtotalXof, commissionXof: o.payment.commissionXof, trip: routeOf(o.payment.booking.trip), tripId: o.payment.booking.trip.id,
      })),
      take,
      skip,
    };
  }
}
