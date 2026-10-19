import { MAX_FARE_XOF, suggestFare, validateFare } from './fare';

describe('suggestFare (aide facultative)', () => {
  it('arrondit à 50 FCFA', () => {
    expect(suggestFare(32_000)).toBe(1600);
    expect(suggestFare(32_400)).toBe(1600);
  });
  it('borne seulement la suggestion', () => {
    expect(suggestFare(1_000)).toBe(300);
    expect(suggestFare(500_000)).toBe(5000);
  });
});

describe('validateFare (prix libre)', () => {
  it('accepte tout entier positif ou nul, sans minimum ni maximum', () => {
    expect(validateFare(0)).toBeNull();
    expect(validateFare(1)).toBeNull();
    expect(validateFare(100)).toBeNull();
    expect(validateFare(250_000)).toBeNull();
  });
  it('refuse un montant négatif, fractionnaire ou non numérique', () => {
    expect(validateFare(-1)).toContain('entier');
    expect(validateFare(1500.5)).toContain('entier');
    expect(validateFare(Number.NaN)).toContain('entier');
    expect(validateFare(Number.POSITIVE_INFINITY)).toContain('entier');
  });
});

describe('borne technique du prix', () => {
  it('accepte la borne et refuse au-delà (entier 32 bits de la base)', () => {
    expect(validateFare(MAX_FARE_XOF)).toBeNull();
    expect(validateFare(MAX_FARE_XOF + 1)).toContain('trop élevé');
  });
});
