import { endOfLocalDay, isValidTimeZone, localHour, localToUtc, offsetMs, sameLocalDay } from './timezone';

const H = 3_600_000;

describe('timezone', () => {
  it('reconnaît les fuseaux valides et refuse les autres', () => {
    expect(isValidTimeZone('Africa/Porto-Novo')).toBe(true);
    expect(isValidTimeZone('Europe/Paris')).toBe(true);
    expect(isValidTimeZone('Mars/Olympus')).toBe(false);
    expect(isValidTimeZone('')).toBe(false);
    expect(isValidTimeZone(42)).toBe(false);
  });

  it('le Bénin est à UTC+1 toute l’année', () => {
    expect(offsetMs(new Date('2026-01-15T12:00:00Z'), 'Africa/Porto-Novo')).toBe(H);
    expect(offsetMs(new Date('2026-07-15T12:00:00Z'), 'Africa/Porto-Novo')).toBe(H);
  });

  it('suit l’heure d’été d’un autre pays', () => {
    expect(offsetMs(new Date('2026-01-15T12:00:00Z'), 'Europe/Paris')).toBe(H);
    expect(offsetMs(new Date('2026-07-15T12:00:00Z'), 'Europe/Paris')).toBe(2 * H);
  });

  it('heure locale', () => {
    expect(localHour(new Date('2026-03-01T23:30:00Z'), 'Africa/Porto-Novo')).toBe(0);
    expect(localHour(new Date('2026-03-01T12:00:00Z'), 'Africa/Porto-Novo')).toBe(13);
    expect(localHour(new Date('2026-03-01T12:00:00Z'), 'Africa/Abidjan')).toBe(12);
  });

  it('localToUtc : 07:30 à Porto-Novo = 06:30 UTC', () => {
    expect(localToUtc(2026, 2, 1, '07:30', 'Africa/Porto-Novo').toISOString()).toBe('2026-03-01T06:30:00.000Z');
    expect(localToUtc(2026, 6, 1, '07:30', 'Europe/Paris').toISOString()).toBe('2026-07-01T05:30:00.000Z');
  });

  it('fin de journée locale', () => {
    // 23h30 UTC = 00h30 le lendemain à Porto-Novo : la journée se termine le lendemain à 22h59 UTC
    expect(endOfLocalDay(new Date('2026-03-01T23:30:00Z'), 'Africa/Porto-Novo').toISOString()).toBe('2026-03-02T22:59:59.999Z');
    expect(endOfLocalDay(new Date('2026-03-01T10:00:00Z'), 'Africa/Porto-Novo').toISOString()).toBe('2026-03-01T22:59:59.999Z');
    expect(endOfLocalDay(new Date('2026-12-31T10:00:00Z'), 'Africa/Porto-Novo').toISOString()).toBe('2026-12-31T22:59:59.999Z');
  });

  it('même jour local', () => {
    expect(sameLocalDay(new Date('2026-03-01T22:00:00Z'), new Date('2026-03-01T05:00:00Z'), 'Africa/Porto-Novo')).toBe(true);
    expect(sameLocalDay(new Date('2026-03-01T23:00:00Z'), new Date('2026-03-01T05:00:00Z'), 'Africa/Porto-Novo')).toBe(false);
  });
});
