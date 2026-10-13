import { maxPayable, payoutViolation } from './payout-guard';

const base = { passengerPaysXof: 2000, refundedXof: 0, driverNetXof: 1800 };

describe('maxPayable', () => {
  it('plafonne au net du conducteur une fois le trajet réalisé', () => {
    expect(maxPayable({ ...base, status: 'RELEASED' })).toBe(1800);
  });
  it('plafonne à la part conservée après un remboursement partiel', () => {
    expect(maxPayable({ ...base, status: 'PARTIALLY_REFUNDED', refundedXof: 1600 })).toBe(400);
  });
  it('ne permet rien tant que les fonds sont en séquestre, en litige, échoués ou remboursés', () => {
    for (const status of ['PENDING', 'HELD', 'DISPUTED', 'FAILED', 'REFUNDED'] as const) expect(maxPayable({ ...base, status })).toBe(0);
  });
});

describe('payoutViolation', () => {
  const released = { ...base, status: 'RELEASED' as const };
  it('accepte un reversement dans le plafond', () => {
    expect(payoutViolation(1800, 0, released)).toBeNull();
  });
  it('refuse de dépasser le net, y compris cumulé avec ce qui a déjà été payé', () => {
    expect(payoutViolation(1801, 0, released)).toContain('supérieur');
    expect(payoutViolation(900, 1000, released)).toContain('supérieur');
  });
  it('refuse un montant invalide ou un paiement non libéré', () => {
    expect(payoutViolation(0, 0, released)).toContain('invalide');
    expect(payoutViolation(10.5, 0, released)).toContain('invalide');
    expect(payoutViolation(100, 0, { ...base, status: 'HELD' })).toContain('supérieur');
  });
});
