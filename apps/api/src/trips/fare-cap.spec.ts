import { DEFAULT_FARE_CAP, fareCapXof, validateFareCap } from './fare';

const on = { enabled: true, perKmXof: 100, marginPct: 0 };

describe('plafond de prix', () => {
  it('est inactif par défaut : le prix reste libre', () => {
    expect(DEFAULT_FARE_CAP).toEqual({ enabled: false, perKmXof: null, marginPct: 0 });
    expect(fareCapXof(DEFAULT_FARE_CAP, null, 50_000)).toBeNull();
    expect(fareCapXof({ ...DEFAULT_FARE_CAP, perKmXof: 100 }, 5000, 50_000)).toBeNull(); // désactivé : même un corridor plafonné est ignoré
  });

  it('plafond au kilomètre, arrondi à l’entier inférieur', () => {
    expect(fareCapXof(on, null, 30_000)).toBe(3000);
    expect(fareCapXof(on, null, 28_749)).toBe(2874);
    expect(fareCapXof(on, null, 0)).toBe(0);
    expect(fareCapXof(on, null, -5)).toBe(0);
  });

  it('applique la marge', () => {
    expect(fareCapXof({ ...on, marginPct: 20 }, null, 30_000)).toBe(3600);
  });

  it('sans plafond au kilomètre ni corridor plafonné : aucun plafond', () => {
    expect(fareCapXof({ enabled: true, perKmXof: null, marginPct: 20 }, null, 30_000)).toBeNull();
    expect(fareCapXof({ enabled: true, perKmXof: null, marginPct: 20 }, undefined, 30_000)).toBeNull();
  });

  it('le plafond du corridor prime sur le kilomètre, dans les deux sens', () => {
    expect(fareCapXof(on, 800, 30_000)).toBe(800);
    expect(fareCapXof(on, 9000, 30_000)).toBe(9000);
    expect(fareCapXof({ enabled: true, perKmXof: null, marginPct: 0 }, 1500, 30_000)).toBe(1500);
    expect(fareCapXof(on, 0, 30_000)).toBe(0); // un corridor à 0 = gratuit obligatoire
  });

  it('valide un prix', () => {
    expect(validateFareCap(3000, 3000)).toBeNull();
    expect(validateFareCap(3001, 3000)).toMatch(/3000 FCFA/);
    expect(validateFareCap(0, 0)).toBeNull(); // gratuit toujours permis
    expect(validateFareCap(999_999, null)).toBeNull();
  });
});
