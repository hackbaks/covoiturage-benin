import { describe, expect, it } from 'vitest';
import {
  commissionFromForm, formatPercent, payoutDelayFromForm, previewAmounts, previewRefund, tiersFromForm,
  validateCancellationPolicy, validateCommissionPolicy, validatePayoutDelay,
} from '../money';

const form = (entries: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(entries)) f.set(k, v);
  return f;
};
const DEFAULT_TIERS = [{ minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }];

describe('validateCommissionPolicy (aligné sur l’API)', () => {
  it('accepte un pourcentage et un montant fixe valides', () => {
    expect(validateCommissionPolicy({ mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' })).toBeNull();
    expect(validateCommissionPolicy({ mode: 'FIXED', value: 200, chargedTo: 'PASSENGER' })).toBeNull();
    expect(validateCommissionPolicy({ mode: 'PERCENT', value: 0, chargedTo: 'DRIVER' })).toBeNull();
  });
  it('refuse plus de 50 %, une valeur négative, illisible ou une commission fixe décimale', () => {
    expect(validateCommissionPolicy({ mode: 'PERCENT', value: 51, chargedTo: 'DRIVER' })).toMatch(/50 %/);
    expect(validateCommissionPolicy({ mode: 'FIXED', value: -1, chargedTo: 'DRIVER' })).toMatch(/positive/);
    expect(validateCommissionPolicy({ mode: 'FIXED', value: Number.NaN, chargedTo: 'DRIVER' })).toMatch(/positive/);
    expect(validateCommissionPolicy({ mode: 'FIXED', value: 10.5, chargedTo: 'DRIVER' })).toMatch(/entier/);
  });
  it('refuse un mode ou un payeur inconnu', () => {
    expect(validateCommissionPolicy({ mode: 'X' as never, value: 1, chargedTo: 'DRIVER' })).toMatch(/Mode/);
    expect(validateCommissionPolicy({ mode: 'FIXED', value: 1, chargedTo: 'Z' as never })).toMatch(/payeur/);
  });
});

describe('validateCancellationPolicy (aligné sur l’API)', () => {
  it('accepte la grille par défaut', () => expect(validateCancellationPolicy({ tiers: DEFAULT_TIERS })).toBeNull());
  it('exige au moins un palier et un dernier palier à 0 h', () => {
    expect(validateCancellationPolicy({ tiers: [] })).toMatch(/Au moins un palier/);
    expect(validateCancellationPolicy({ tiers: [{ minHours: 24, penaltyPct: 0 }] })).toMatch(/0 h/);
  });
  it('exige des paliers décroissants et des pénalités entières de 0 à 100', () => {
    expect(validateCancellationPolicy({ tiers: [{ minHours: 2, penaltyPct: 0 }, { minHours: 24, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }] })).toMatch(/classés/);
    expect(validateCancellationPolicy({ tiers: [{ minHours: 2, penaltyPct: 101 }, { minHours: 0, penaltyPct: 50 }] })).toMatch(/entier entre 0 et 100/);
    expect(validateCancellationPolicy({ tiers: [{ minHours: 2, penaltyPct: 10.5 }, { minHours: 0, penaltyPct: 50 }] })).toMatch(/entier/);
    expect(validateCancellationPolicy({ tiers: [{ minHours: -1, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }] })).toMatch(/positives/);
  });
  it('limite le nombre de paliers', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ minHours: 9 - i - 1, penaltyPct: i }));
    expect(validateCancellationPolicy({ tiers: many })).toMatch(/Au plus/);
  });
});

describe('validatePayoutDelay', () => {
  it('accepte 0 à 720 heures entières', () => {
    expect(validatePayoutDelay(0)).toBeNull();
    expect(validatePayoutDelay(720)).toBeNull();
    expect(validatePayoutDelay(721)).toMatch(/720/);
    expect(validatePayoutDelay(1.5)).toMatch(/entier/);
    expect(validatePayoutDelay(Number.NaN)).toMatch(/entier/);
  });
});

describe('previewAmounts', () => {
  it('commission à la charge du conducteur : le passager paie le prix, le conducteur reçoit le net', () => {
    expect(previewAmounts(2000, 2, { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' })).toEqual({ subtotalXof: 4000, commissionXof: 400, passengerPaysXof: 4000, driverNetXof: 3600 });
  });
  it('commission à la charge du passager : elle s’ajoute au prix', () => {
    expect(previewAmounts(2000, 2, { mode: 'FIXED', value: 300, chargedTo: 'PASSENGER' })).toEqual({ subtotalXof: 4000, commissionXof: 300, passengerPaysXof: 4300, driverNetXof: 4000 });
  });
  it('arrondit la commission à l’entier inférieur et ne dépasse jamais le prix côté conducteur', () => {
    expect(previewAmounts(333, 1, { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' })?.commissionXof).toBe(33);
    expect(previewAmounts(100, 1, { mode: 'FIXED', value: 500, chargedTo: 'DRIVER' })).toMatchObject({ commissionXof: 100, driverNetXof: 0 });
  });
  it('un trajet gratuit n’a aucune commission', () => {
    expect(previewAmounts(0, 3, { mode: 'FIXED', value: 300, chargedTo: 'PASSENGER' })).toMatchObject({ commissionXof: 0, passengerPaysXof: 0 });
  });
  it('renvoie null plutôt que de lever une exception pour une saisie illisible', () => {
    expect(previewAmounts(Number.NaN, 1, { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' })).toBeNull();
    expect(previewAmounts(1000, 0, { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' })).toBeNull();
    expect(previewAmounts(1000, 1, { mode: 'PERCENT', value: 90, chargedTo: 'DRIVER' })).toBeNull();
  });
  it('payé = net du conducteur + commission quand elle est à la charge du conducteur', () => {
    for (const price of [0, 50, 333, 1999, 10000]) {
      const a = previewAmounts(price, 3, { mode: 'PERCENT', value: 12.5, chargedTo: 'DRIVER' })!;
      expect(a.passengerPaysXof).toBe(a.driverNetXof + a.commissionXof);
    }
  });
});

describe('previewRefund', () => {
  const policy = { tiers: DEFAULT_TIERS };
  it('applique le palier selon le délai', () => {
    expect(previewRefund(4000, 30, policy)).toEqual({ refundXof: 4000, penaltyXof: 0, penaltyPct: 0 });
    expect(previewRefund(4000, 5, policy)).toEqual({ refundXof: 3600, penaltyXof: 400, penaltyPct: 10 });
    expect(previewRefund(4000, 1, policy)).toEqual({ refundXof: 2000, penaltyXof: 2000, penaltyPct: 50 });
    expect(previewRefund(4000, 24, policy)?.penaltyPct).toBe(0);
    expect(previewRefund(4000, -3, policy)?.penaltyPct).toBe(50);
  });
  it('rien à rembourser pour un trajet gratuit ; null si la politique ou la saisie est invalide', () => {
    expect(previewRefund(0, 5, policy)).toEqual({ refundXof: 0, penaltyXof: 0, penaltyPct: 0 });
    expect(previewRefund(4000, 5, { tiers: [] })).toBeNull();
    expect(previewRefund(Number.NaN, 5, policy)).toBeNull();
    expect(previewRefund(4000, Number.NaN, policy)).toBeNull();
  });
});

describe('lecture des formulaires', () => {
  it('commissionFromForm lit mode, valeur (virgule décimale) et payeur', () => {
    expect(commissionFromForm(form({ mode: 'PERCENT', value: '7,5', chargedTo: 'DRIVER' }))).toEqual({ mode: 'PERCENT', value: 7.5, chargedTo: 'DRIVER' });
    expect(Number.isNaN(commissionFromForm(form({ mode: 'PERCENT', value: '', chargedTo: 'DRIVER' })).value)).toBe(true);
  });
  it('tiersFromForm ignore les lignes vides et refuse une ligne à moitié remplie', () => {
    expect(tiersFromForm(form({ 'minHours-0': '24', 'penaltyPct-0': '0', 'minHours-1': '', 'penaltyPct-1': '', 'minHours-2': '0', 'penaltyPct-2': '50' }))).toEqual([
      { minHours: 24, penaltyPct: 0 }, { minHours: 0, penaltyPct: 50 },
    ]);
    expect(() => tiersFromForm(form({ 'minHours-0': '24' }))).toThrow(/Palier 1/);
  });
  it('payoutDelayFromForm et formatPercent', () => {
    expect(payoutDelayFromForm(form({ delayHours: '48' }))).toBe(48);
    expect(formatPercent(12.5)).toMatch(/^12,5\s?%$/);
  });
});
