import { canModify, modificationDeadline, priceDeltaXof } from './booking-modification';

const departure = new Date('2026-10-13T10:00:00Z');

describe('modification d’une réservation', () => {
  it('fixe l’échéance X heures avant le départ', () => {
    expect(modificationDeadline(departure, 2).toISOString()).toBe('2026-10-13T08:00:00.000Z');
  });
  it('autorise la modification jusqu’à l’échéance incluse, pas après', () => {
    expect(canModify(new Date('2026-10-13T08:00:00Z'), departure, 2)).toBe(true);
    expect(canModify(new Date('2026-10-13T08:00:01Z'), departure, 2)).toBe(false);
  });
  it('calcule la variation de prix, négative en cas de réduction', () => {
    expect(priceDeltaXof(1500, 1, 3)).toBe(3000);
    expect(priceDeltaXof(1500, 3, 1)).toBe(-3000);
    expect(priceDeltaXof(null, 1, 2)).toBeNull();
  });
});
