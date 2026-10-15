import type { StatementLine } from './provider';

/** Opération connue du grand livre, vue du rapprochement. */
export interface LedgerOperation {
  kind: 'charge' | 'refund' | 'payout';
  paymentId: string;
  providerRef: string | null;
  amountXof: number;
}

export type DiscrepancyKind =
  | 'LATE_DEBIT'
  | 'LEDGER_WITHOUT_DEBIT'
  | 'AMOUNT_MISMATCH'
  | 'REFUND_NOT_CONFIRMED'
  | 'PAYOUT_NOT_CONFIRMED'
  | 'UNKNOWN_AT_LEDGER'
  | 'MISSING_IN_STATEMENT'
  | 'STUCK_PENDING'
  | 'TOPUP_UNCONFIRMED';

export interface FoundDiscrepancy {
  kind: DiscrepancyKind;
  paymentId: string | null;
  providerRef: string | null;
  ledgerXof: number | null;
  providerXof: number | null;
  note: string;
}

/**
 * Compare un relevé opérateur au grand livre. Fonction pure : ne corrige rien, ne fait que lister les écarts.
 * - une ligne réussie du relevé que le grand livre ignore : `UNKNOWN_AT_LEDGER` (argent encaissé sans écriture) ;
 * - une opération du grand livre absente d'un relevé réussi : `MISSING_IN_STATEMENT` ;
 * - même référence, montants différents : `AMOUNT_MISMATCH`.
 * Les lignes en échec ou en attente du relevé ne sont pas des mouvements d'argent et sont ignorées.
 */
export function compareStatement(ledger: readonly LedgerOperation[], statement: readonly StatementLine[]): FoundDiscrepancy[] {
  const found: FoundDiscrepancy[] = [];
  const ok = statement.filter((l) => l.status === 'SUCCESS');
  const byRef = new Map(ok.map((l) => [`${l.kind}:${l.providerRef}`, l]));
  const known = new Set<string>();

  for (const op of ledger) {
    if (!op.providerRef) continue;
    const key = `${op.kind}:${op.providerRef}`;
    known.add(key);
    const line = byRef.get(key);
    if (!line) {
      found.push({ kind: 'MISSING_IN_STATEMENT', paymentId: op.paymentId, providerRef: op.providerRef, ledgerXof: op.amountXof, providerXof: null, note: `Opération ${op.kind} enregistrée mais absente du relevé de l'opérateur` });
    } else if (line.amountXof !== op.amountXof) {
      found.push({ kind: 'AMOUNT_MISMATCH', paymentId: op.paymentId, providerRef: op.providerRef, ledgerXof: op.amountXof, providerXof: line.amountXof, note: `Montant ${op.kind} différent : grand livre ${op.amountXof}, opérateur ${line.amountXof}` });
    }
  }
  for (const line of ok) {
    if (known.has(`${line.kind}:${line.providerRef}`)) continue;
    found.push({ kind: 'UNKNOWN_AT_LEDGER', paymentId: line.reference, providerRef: line.providerRef, ledgerXof: null, providerXof: line.amountXof, note: `Transaction ${line.kind} réussie chez l'opérateur sans écriture au grand livre` });
  }
  return found;
}

export const discrepancyFingerprint = (d: Pick<FoundDiscrepancy, 'kind' | 'paymentId' | 'providerRef'>) => `${d.kind}:${d.paymentId ?? ''}:${d.providerRef ?? ''}`;

/** Bornes UTC d'une journée du Bénin (UTC+1, sans heure d'été). */
export function beninDayRange(day: Date): { from: Date; to: Date } {
  const shifted = new Date(day.getTime() + 3_600_000);
  const start = Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) - 3_600_000;
  return { from: new Date(start), to: new Date(start + 86_400_000) };
}
