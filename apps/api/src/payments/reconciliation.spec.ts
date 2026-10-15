import { beninDayRange, compareStatement, discrepancyFingerprint, LedgerOperation } from './reconciliation';
import type { StatementLine } from './provider';

const line = (o: Partial<StatementLine>): StatementLine => ({ kind: 'charge', providerRef: 'R1', reference: 'p1', amountXof: 2000, feeXof: null, status: 'SUCCESS', at: new Date(), ...o });
const op = (o: Partial<LedgerOperation>): LedgerOperation => ({ kind: 'charge', paymentId: 'p1', providerRef: 'R1', amountXof: 2000, ...o });

describe('compareStatement', () => {
  it('ne signale rien quand le relevé et le grand livre concordent', () => {
    expect(compareStatement([op({}), op({ kind: 'payout', providerRef: 'R2', amountXof: 1800 })], [line({}), line({ kind: 'payout', providerRef: 'R2', amountXof: 1800 })])).toEqual([]);
  });

  it('signale un encaissement que le grand livre ignore', () => {
    expect(compareStatement([], [line({ providerRef: 'R9', amountXof: 5000 })])).toMatchObject([{ kind: 'UNKNOWN_AT_LEDGER', providerRef: 'R9', providerXof: 5000, ledgerXof: null }]);
  });

  it('signale une opération enregistrée mais absente du relevé', () => {
    expect(compareStatement([op({})], [])).toMatchObject([{ kind: 'MISSING_IN_STATEMENT', paymentId: 'p1', ledgerXof: 2000 }]);
  });

  it('signale un montant différent', () => {
    expect(compareStatement([op({})], [line({ amountXof: 1500 })])).toMatchObject([{ kind: 'AMOUNT_MISMATCH', ledgerXof: 2000, providerXof: 1500 }]);
  });

  it('distingue débit, remboursement et reversement portant la même référence', () => {
    expect(compareStatement([op({ kind: 'refund' })], [line({ kind: 'charge' })]).map((d) => d.kind).sort()).toEqual(['MISSING_IN_STATEMENT', 'UNKNOWN_AT_LEDGER']);
  });

  it('ignore les lignes en échec ou en attente : ce ne sont pas des mouvements d’argent', () => {
    expect(compareStatement([], [line({ status: 'FAILED' }), line({ providerRef: 'R3', status: 'PENDING' })])).toEqual([]);
  });

  it('ignore une opération du grand livre sans référence (pas encore transmise)', () => {
    expect(compareStatement([op({ providerRef: null })], [])).toEqual([]);
  });
});

describe('beninDayRange', () => {
  it('une journée du Bénin commence à 23 h UTC la veille (UTC+1)', () => {
    const { from, to } = beninDayRange(new Date('2026-10-15T10:00:00Z'));
    expect(from.toISOString()).toBe('2026-10-14T23:00:00.000Z');
    expect(to.toISOString()).toBe('2026-10-15T23:00:00.000Z');
  });
  it('23 h 30 UTC appartient déjà au jour suivant au Bénin', () => {
    expect(beninDayRange(new Date('2026-10-15T23:30:00Z')).from.toISOString()).toBe('2026-10-15T23:00:00.000Z');
  });
});

it('l’empreinte d’un écart est stable', () => {
  expect(discrepancyFingerprint({ kind: 'LATE_DEBIT', paymentId: 'p', providerRef: null })).toBe('LATE_DEBIT:p:');
});
