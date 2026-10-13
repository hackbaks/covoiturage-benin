import { inQuietHours, isAlwaysDelivered, isMuted, mutableTypes, quietEnd, validateQuietHours } from './notification-rules';

// 21:30 UTC = 22:30 au Bénin
const at = (utcHour: number, min = 0) => new Date(Date.UTC(2026, 5, 1, utcHour, min));

describe('plage silencieuse (heure du Bénin)', () => {
  const night = { startHour: 22, endHour: 7 };
  it('retient dans la plage qui passe minuit', () => {
    expect(inQuietHours(at(21, 30), night)).toBe(true); // 22:30
    expect(inQuietHours(at(3), night)).toBe(true); // 04:00
    expect(inQuietHours(at(5, 59), night)).toBe(true); // 06:59
  });
  it('laisse passer hors plage', () => {
    expect(inQuietHours(at(6), night)).toBe(false); // 07:00 pile = fin
    expect(inQuietHours(at(12), night)).toBe(false);
    expect(inQuietHours(at(20, 59), night)).toBe(false); // 21:59
  });
  it('gère une plage dans la même journée', () => {
    const day = { startHour: 13, endHour: 15 };
    expect(inQuietHours(at(12, 30), day)).toBe(true); // 13:30
    expect(inQuietHours(at(14), day)).toBe(false);
  });
  it('est inactive sans plage ou plage vide', () => {
    expect(inQuietHours(at(21), { startHour: null, endHour: null })).toBe(false);
    expect(inQuietHours(at(21), { startHour: 5, endHour: 5 })).toBe(false);
  });
  it('calcule la fin de plage', () => {
    const nextDay = (h: number) => new Date(Date.UTC(2026, 5, 2, h));
    expect(quietEnd(at(21, 30), night)).toEqual(nextDay(6)); // 22:30 -> 07:00 Bénin = 06:00 UTC le lendemain
    expect(quietEnd(at(3), night)).toEqual(at(6)); // 04:00 -> 07:00 le même jour
    expect(quietEnd(at(12), night)).toBeNull();
  });
  it('valide la saisie', () => {
    expect(validateQuietHours(null, null)).toBeNull();
    expect(validateQuietHours(22, 7)).toBeNull();
    expect(validateQuietHours(22, null)).toMatch(/deux heures/);
    expect(validateQuietHours(24, 7)).toMatch(/0 à 23/);
    expect(validateQuietHours(7, 7)).toMatch(/même heure/);
  });
});

describe('événements critiques et types désactivables', () => {
  it('paiement, remboursement, rappel, urgence et annulation par le conducteur passent toujours', () => {
    for (const t of ['PAYMENT_CONFIRMED', 'REFUND_DONE', 'TRIP_REMINDER', 'EMERGENCY_ALERT', 'TRIP_CANCELLED']) expect(isAlwaysDelivered(t)).toBe(true);
    expect(isAlwaysDelivered('BOOKING_CANCELLED', { by: 'DRIVER' })).toBe(true);
    expect(isAlwaysDelivered('BOOKING_CANCELLED', { by: 'PASSENGER' })).toBe(false);
    expect(isAlwaysDelivered('REVIEW_REQUEST')).toBe(false);
  });
  it('un type critique ne peut jamais être désactivé', () => {
    expect(isMuted('REFUND_DONE', ['REFUND_DONE'])).toBe(false);
    expect(isMuted('REVIEW_REQUEST', ['REVIEW_REQUEST'])).toBe(true);
    expect(isMuted('REVIEW_REQUEST', [])).toBe(false);
    expect(isMuted('REVIEW_REQUEST', null)).toBe(false);
  });
  it('la liste des types désactivables exclut les critiques', () => {
    const list = mutableTypes();
    expect(list).toContain('REVIEW_REQUEST');
    expect(list).not.toContain('PAYMENT_CONFIRMED');
    expect(list).not.toContain('EMERGENCY_ALERT');
    expect(list).not.toContain('BOOKING_CANCELLED');
  });
});
