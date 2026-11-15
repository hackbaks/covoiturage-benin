import type { TransactionType } from './api-types';

export type TypeFilter = TransactionType | 'ALL';
export type Period = '30' | '90' | 'ALL';

export function periodStart(period: Period, now: Date = new Date()): Date | undefined {
  return period === 'ALL' ? undefined : new Date(now.getTime() - Number(period) * 86_400_000);
}

export const TYPES: { value: TypeFilter; label: string }[] = [
  { value: 'ALL', label: 'Tout' },
  { value: 'PAYMENT', label: 'Paiements' },
  { value: 'REFUND', label: 'Remboursements' },
  { value: 'PAYOUT', label: 'Reversements' },
];
export const PERIODS: { value: Period; label: string }[] = [
  { value: '30', label: '30 jours' },
  { value: '90', label: '90 jours' },
  { value: 'ALL', label: 'Tout' },
];
export const STATUSES = [
  { value: '', label: 'Tous' },
  { value: 'HELD', label: 'Reçus' },
  { value: 'REFUNDED', label: 'Remboursés' },
  { value: 'FAILED', label: 'Échoués' },
];

/** Signe affiché devant le montant : un paiement sort du portefeuille, remboursement et reversement y entrent. */
export const amountSign = (type: TransactionType): '+' | '−' => (type === 'PAYMENT' ? '−' : '+');
