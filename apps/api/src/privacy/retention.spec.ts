import { cutoff, IDENTITY_REJECTED_PURGE_DAYS, purgeDate, RETENTION_DAYS } from './retention';

describe('durées de conservation', () => {
  const now = new Date('2026-10-15T12:00:00Z');

  it('calcule la date limite en jours', () => {
    expect(cutoff('otp', now).toISOString()).toBe('2026-10-14T12:00:00.000Z');
    expect(cutoff('message', now).toISOString()).toBe('2025-10-15T12:00:00.000Z');
  });

  it('la position en direct et les codes ne dépassent pas 24 h', () => {
    expect(RETENTION_DAYS.tripLocation).toBeLessThanOrEqual(1);
    expect(RETENTION_DAYS.otp).toBeLessThanOrEqual(1);
  });
});

describe('données financières et journal d’audit', () => {
  it('n’ont aucune durée de purge : conservation de 7 ans minimum, jamais supprimées par la purge nocturne', () => {
    for (const key of Object.keys(RETENTION_DAYS)) expect(key).not.toMatch(/audit|payment|ledger|refund|payout|transaction/i);
  });
});

describe('purgeDate', () => {
  const now = new Date('2026-10-12T00:00:00Z');
  it('ajoute le délai configuré en jours', () => {
    expect(purgeDate(now, 30).toISOString()).toBe('2026-11-11T00:00:00.000Z');
  });
  it('retombe sur le délai par défaut si la valeur est invalide', () => {
    expect(purgeDate(now, 0).getTime() - now.getTime()).toBe(IDENTITY_REJECTED_PURGE_DAYS * 86_400_000);
    expect(purgeDate(now, Number.NaN).getTime()).toBe(purgeDate(now, 30).getTime());
  });
});
