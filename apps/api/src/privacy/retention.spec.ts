import { cutoff, RETENTION_DAYS } from './retention';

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
