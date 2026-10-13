import type { BarDatum } from './chart';
import { toCsv } from './csv';
import { LEDGER_LABELS, STATUS_LABELS, label } from './format';

/** Réponse de `GET /admin/finance/summary` (apps/api/src/payments/transactions.service.ts). */
export interface FinanceSummary {
  period: { from: string; to: string };
  collectedXof: number;
  commissionsXof: number;
  penaltiesXof: number;
  refundedXof: number;
  paidOutXof: number;
  payments: { status: string; count: number; passengerPaysXof: number; commissionXof: number }[];
  payouts: { status: string; count: number; amountXof: number }[];
  prices: { tripsPublished: number; averageTripPriceXof: number; averagePaidSubtotalXof: number };
}

export interface LedgerEntry {
  id: string;
  paymentId: string | null;
  userId: string | null;
  type: string;
  amountXof: number;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface AuditEntry {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

/** Réponse de `GET /transactions/audit`. */
export interface FinanceAudit {
  ledger: LedgerEntry[];
  ledgerTotal: number;
  auditLogs: AuditEntry[];
  take: number;
  skip: number;
}

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  FINANCE_REFUND_MANUAL: 'Remboursement manuel',
  FINANCE_PAYOUT_FROZEN: 'Gel de fonds ou de reversement',
  FINANCE_DISPUTE_RELEASED: 'Fin de litige',
  FINANCE_SETTING_CHANGED: 'Réglage financier modifié',
  FINANCE_AUDIT_VIEWED: 'Consultation du journal comptable',
};

export const PAYMENT_STATUSES = ['PENDING', 'HELD', 'FAILED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'RELEASED', 'DISPUTED'] as const;
export const PAYOUT_STATUSES = ['PENDING', 'PAID', 'FROZEN', 'FAILED'] as const;
export const LEDGER_TYPES = ['PAYMENT', 'COMMISSION', 'REFUND', 'PENALTY', 'PAYOUT'] as const;

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Jour saisi (AAAA-MM-JJ) valide, sinon `undefined` : un filtre d'URL mal formé est ignoré. */
export function dayParam(v: string | undefined): string | undefined {
  return v && DAY.test(v) && !Number.isNaN(Date.parse(v)) ? v : undefined;
}

/** Bornes ISO d'une période de jours (heure du Bénin, UTC+1) : le dernier jour est couvert en entier. */
export function periodQuery(from?: string, to?: string): { from?: string; to?: string } {
  return { from: from ? `${from}T00:00:00+01:00` : undefined, to: to ? `${to}T23:59:59+01:00` : undefined };
}

export const summaryCount = (s: FinanceSummary, status: string): number => s.payments.find((p) => p.status === status)?.count ?? 0;
export const payoutTotal = (s: FinanceSummary, status: string): number => s.payouts.find((p) => p.status === status)?.amountXof ?? 0;
export const payoutCount = (s: FinanceSummary, status: string): number => s.payouts.find((p) => p.status === status)?.count ?? 0;

/** Barres du tableau de bord : flux d'argent de la période. */
export function flowBars(s: FinanceSummary): BarDatum[] {
  return [
    { label: 'Encaissé', value: s.collectedXof },
    { label: 'Commissions', value: s.commissionsXof },
    { label: 'Remboursé', value: s.refundedXof },
    { label: 'Reversé', value: s.paidOutXof },
  ];
}

/** Répartition des paiements par statut (nombre de paiements). */
export function statusBars(s: FinanceSummary): BarDatum[] {
  return s.payments.map((p) => ({ label: label(STATUS_LABELS, p.status), value: p.count }));
}

export interface DisputeRow {
  paymentId: string;
  openedAt: string;
  reason: string | null;
  openedBy: string | null;
  closedAt: string | null;
}

/**
 * Litiges reconstitués depuis le journal financier (aucune liste dédiée côté API) : un gel ouvre le litige, une levée le ferme.
 * Les entrées sont lues de la plus récente à la plus ancienne (ordre de l'API).
 */
export function disputesFromAudit(logs: AuditEntry[]): { open: DisputeRow[]; closed: DisputeRow[] } {
  const byPayment = new Map<string, DisputeRow>();
  for (const e of [...logs].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    if (!e.targetId) continue;
    if (e.action === 'FINANCE_PAYOUT_FROZEN') {
      const reason = typeof e.metadata?.reason === 'string' ? e.metadata.reason : null;
      byPayment.set(e.targetId, { paymentId: e.targetId, openedAt: e.createdAt, reason, openedBy: e.actorId, closedAt: null });
    } else if (e.action === 'FINANCE_DISPUTE_RELEASED') {
      const row = byPayment.get(e.targetId);
      if (row) byPayment.set(e.targetId, { ...row, closedAt: e.createdAt });
    }
  }
  const rows = [...byPayment.values()].sort((a, b) => b.openedAt.localeCompare(a.openedAt));
  return { open: rows.filter((r) => !r.closedAt), closed: rows.filter((r) => r.closedAt) };
}

export const LEDGER_CSV_COLUMNS = ['date', 'type', 'montant_fcfa', 'paiement', 'utilisateur', 'reference'];

/** Export CSV du journal comptable (cellules neutralisées contre l'injection de formules). */
export function ledgerCsv(entries: LedgerEntry[]): string {
  return toCsv(
    LEDGER_CSV_COLUMNS,
    entries.map((e) => ({
      date: e.createdAt, type: label(LEDGER_LABELS, e.type), montant_fcfa: e.amountXof, paiement: e.paymentId, utilisateur: e.userId, reference: e.id,
    })),
  );
}

/** Actions possibles selon l'état (mêmes règles que l'API : elle refuse de toute façon un état incompatible). */
export function availableActions(p: { status: string; payout: { status: string } | null }) {
  return {
    refund: p.status === 'HELD' || p.status === 'DISPUTED',
    freeze: p.status === 'HELD' || (p.status === 'RELEASED' && p.payout?.status === 'PENDING'),
    release: p.status === 'DISPUTED' || p.payout?.status === 'FROZEN',
  };
}
