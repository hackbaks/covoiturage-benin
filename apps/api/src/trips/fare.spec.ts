import { fareCap, suggestFare, validateFare } from './fare';

describe('suggestFare', () => {
  it('arrondit à 50 FCFA', () => {
    expect(suggestFare(32_000)).toBe(1600);
    expect(suggestFare(32_400)).toBe(1600);
  });
  it('applique un plancher et un plafond', () => {
    expect(suggestFare(1_000)).toBe(300);
    expect(suggestFare(500_000)).toBe(5000);
  });
});

describe('validateFare', () => {
  it('accepte un tarif dans les limites', () => {
    expect(validateFare(1500, 1600)).toBeNull();
    expect(validateFare(1600, 1600)).toBeNull();
  });
  it('refuse un tarif au-dessus du plafond (empêche le détournement en transport rémunéré)', () => {
    expect(validateFare(2500, 1600)).toContain('maximale');
    expect(fareCap(1600)).toBe(1600);
  });
  it('refuse un tarif sous le minimum ou non entier', () => {
    expect(validateFare(100, 1600)).toContain('minimale');
    expect(validateFare(1500.5, 1600)).toContain('minimale');
  });
});
