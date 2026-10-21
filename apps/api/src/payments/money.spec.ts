import {
  cancellationTermsFor,
  cancellationTiersView,
  canPaymentTransition,
  computeAmounts,
  DEFAULT_CANCELLATION,
  DEFAULT_COMMISSION,
  hoursBeforeDeparture,
  refundAmountOnCancel,
  refundOnPassengerCancel,
  splitPenalty,
  validateCancellationPolicy,
  validateCommissionPolicy,
} from './money';

describe('computeAmounts', () => {
  it('commission à la charge du conducteur : le passager paie le prix, le conducteur reçoit le net', () => {
    const a = computeAmounts(2000, 2, { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' });
    expect(a).toEqual({ subtotalXof: 4000, commissionXof: 400, passengerPaysXof: 4000, driverNetXof: 3600 });
  });

  it('commission à la charge du passager : elle s’ajoute au prix', () => {
    const a = computeAmounts(2000, 1, { mode: 'PERCENT', value: 10, chargedTo: 'PASSENGER' });
    expect(a).toEqual({ subtotalXof: 2000, commissionXof: 200, passengerPaysXof: 2200, driverNetXof: 2000 });
  });

  it('commission fixe par réservation', () => {
    const a = computeAmounts(1500, 2, { mode: 'FIXED', value: 250, chargedTo: 'DRIVER' });
    expect(a.commissionXof).toBe(250);
    expect(a.driverNetXof).toBe(2750);
  });

  it('la commission à la charge du conducteur ne dépasse jamais le sous-total', () => {
    const a = computeAmounts(1000, 1, { mode: 'FIXED', value: 5000, chargedTo: 'DRIVER' });
    expect(a.commissionXof).toBe(1000);
    expect(a.driverNetXof).toBe(0);
  });

  it('un trajet gratuit ne génère aucune commission ni paiement', () => {
    expect(computeAmounts(0, 3, DEFAULT_COMMISSION)).toEqual({ subtotalXof: 0, commissionXof: 0, passengerPaysXof: 0, driverNetXof: 0 });
  });

  it('conserve l’invariant : passager = net conducteur + commission, en entiers', () => {
    for (const price of [0, 50, 333, 1750, 99999]) {
      for (const policy of [
        DEFAULT_COMMISSION,
        { mode: 'PERCENT' as const, value: 7.5, chargedTo: 'PASSENGER' as const },
        { mode: 'FIXED' as const, value: 100, chargedTo: 'DRIVER' as const },
      ]) {
        const a = computeAmounts(price, 2, policy);
        expect(a.passengerPaysXof).toBe(a.driverNetXof + a.commissionXof);
        expect(Number.isInteger(a.commissionXof)).toBe(true);
      }
    }
  });

  it('refuse un prix ou un nombre de places invalide', () => {
    expect(() => computeAmounts(-1, 1, DEFAULT_COMMISSION)).toThrow();
    expect(() => computeAmounts(100.5, 1, DEFAULT_COMMISSION)).toThrow();
    expect(() => computeAmounts(100, 0, DEFAULT_COMMISSION)).toThrow();
  });
});

describe('refundOnPassengerCancel', () => {
  it('gratuit à plus de 24 h du départ', () => {
    expect(refundOnPassengerCancel(4000, 30, DEFAULT_CANCELLATION)).toEqual({ refundXof: 4000, penaltyXof: 0, penaltyPct: 0 });
  });
  it('10 % entre 2 h et 24 h', () => {
    expect(refundOnPassengerCancel(4000, 5, DEFAULT_CANCELLATION)).toEqual({ refundXof: 3600, penaltyXof: 400, penaltyPct: 10 });
  });
  it('50 % à moins de 2 h', () => {
    expect(refundOnPassengerCancel(4000, 1, DEFAULT_CANCELLATION)).toEqual({ refundXof: 2000, penaltyXof: 2000, penaltyPct: 50 });
  });
  it('au départ ou après : palier le plus sévère', () => {
    expect(refundOnPassengerCancel(1000, -3, DEFAULT_CANCELLATION).penaltyPct).toBe(50);
  });
  it('les bornes de palier sont incluses (24 h pile = gratuit, 2 h pile = 10 %)', () => {
    expect(refundOnPassengerCancel(1000, 24, DEFAULT_CANCELLATION).penaltyPct).toBe(0);
    expect(refundOnPassengerCancel(1000, 2, DEFAULT_CANCELLATION).penaltyPct).toBe(10);
  });
  it('remboursement + pénalité = montant payé, sans fraction de FCFA', () => {
    const r = refundOnPassengerCancel(1001, 5, DEFAULT_CANCELLATION);
    expect(r.refundXof + r.penaltyXof).toBe(1001);
    expect(Number.isInteger(r.penaltyXof)).toBe(true);
  });
  it('un paiement nul ne rembourse rien', () => {
    expect(refundOnPassengerCancel(0, 1, DEFAULT_CANCELLATION)).toEqual({ refundXof: 0, penaltyXof: 0, penaltyPct: 0 });
  });
});

describe('splitPenalty', () => {
  it('la pénalité revient au conducteur, déduction faite de la commission', () => {
    expect(splitPenalty(400, { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' })).toEqual({ driverXof: 360, platformXof: 40 });
  });
  it('commission fixe plafonnée à la pénalité', () => {
    expect(splitPenalty(100, { mode: 'FIXED', value: 250, chargedTo: 'DRIVER' })).toEqual({ driverXof: 0, platformXof: 100 });
  });
});

describe('validation des politiques', () => {
  it('commission : pourcentage entre 0 et 50, montant fixe entier positif', () => {
    expect(validateCommissionPolicy({ mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' })).toBeNull();
    expect(validateCommissionPolicy({ mode: 'PERCENT', value: 80, chargedTo: 'DRIVER' })).not.toBeNull();
    expect(validateCommissionPolicy({ mode: 'FIXED', value: -5, chargedTo: 'DRIVER' })).not.toBeNull();
    expect(validateCommissionPolicy({ mode: 'FIXED', value: 12.5, chargedTo: 'DRIVER' })).not.toBeNull();
    expect(validateCommissionPolicy({ mode: 'PERCENT', value: 10, chargedTo: 'AUTRE' as never })).not.toBeNull();
  });
  it('annulation : paliers décroissants se terminant à 0 h, pourcentages 0..100', () => {
    expect(validateCancellationPolicy(DEFAULT_CANCELLATION)).toBeNull();
    expect(validateCancellationPolicy({ ...DEFAULT_CANCELLATION, tiers: [] })).not.toBeNull();
    expect(validateCancellationPolicy({ ...DEFAULT_CANCELLATION, tiers: [{ minHours: 2, penaltyPct: 10 }] })).not.toBeNull();
    expect(validateCancellationPolicy({ ...DEFAULT_CANCELLATION, tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 0, penaltyPct: 150 }] })).not.toBeNull();
  });
});

describe('transitions de paiement', () => {
  it('suit le cycle PENDING → HELD → RELEASED / REFUNDED', () => {
    expect(canPaymentTransition('PENDING', 'HELD')).toBe(true);
    expect(canPaymentTransition('PENDING', 'FAILED')).toBe(true);
    expect(canPaymentTransition('HELD', 'RELEASED')).toBe(true);
    expect(canPaymentTransition('HELD', 'REFUNDED')).toBe(true);
    expect(canPaymentTransition('HELD', 'PARTIALLY_REFUNDED')).toBe(true);
    expect(canPaymentTransition('HELD', 'DISPUTED')).toBe(true);
    expect(canPaymentTransition('DISPUTED', 'RELEASED')).toBe(true);
    expect(canPaymentTransition('DISPUTED', 'REFUNDED')).toBe(true);
    expect(canPaymentTransition('DISPUTED', 'HELD')).toBe(true); // litige classé sans suite
  });
  it('interdit tout retour en arrière et la sortie d’un état terminal', () => {
    expect(canPaymentTransition('RELEASED', 'REFUNDED')).toBe(false);
    expect(canPaymentTransition('REFUNDED', 'HELD')).toBe(false);
    expect(canPaymentTransition('FAILED', 'HELD')).toBe(false);
    expect(canPaymentTransition('PENDING', 'RELEASED')).toBe(false);
    expect(canPaymentTransition('PARTIALLY_REFUNDED', 'REFUNDED')).toBe(false);
  });
});

describe('barème d’annulation : règle unique pour l’annulation réelle et l’aperçu', () => {
  const dep = new Date('2026-10-20T12:00:00Z');
  const at = (h: number) => new Date(dep.getTime() - h * 3_600_000);

  it('heures restantes avant le départ (négatives si le départ est passé)', () => {
    expect(hoursBeforeDeparture(dep, at(30))).toBe(30);
    expect(hoursBeforeDeparture(dep, new Date(dep.getTime() + 3_600_000))).toBe(-1);
  });

  it('seul le passager qui annule une réservation ACCEPTÉE subit le barème', () => {
    const base = { cancellation: DEFAULT_CANCELLATION, departureAt: dep, now: at(1) };
    expect(cancellationTermsFor({ ...base, byPassenger: true, bookingAccepted: true })).toEqual({ cancellation: DEFAULT_CANCELLATION, hoursBeforeDeparture: 1 });
    expect(cancellationTermsFor({ ...base, byPassenger: true, bookingAccepted: false })).toBeUndefined();
    expect(cancellationTermsFor({ ...base, byPassenger: false, bookingAccepted: true })).toBeUndefined();
  });

  it('sans conditions : remboursement intégral ; avec conditions : même calcul que refundOnPassengerCancel', () => {
    expect(refundAmountOnCancel(2000)).toBe(2000);
    for (const h of [48, 24, 23.9, 5, 2, 1.99, 0, -3]) {
      const terms = { cancellation: DEFAULT_CANCELLATION, hoursBeforeDeparture: h };
      expect(refundAmountOnCancel(2000, terms)).toBe(refundOnPassengerCancel(2000, h, DEFAULT_CANCELLATION).refundXof);
    }
    expect(refundAmountOnCancel(2000, { cancellation: DEFAULT_CANCELLATION, hoursBeforeDeparture: 1 })).toBe(1000);
  });

  it('présente les paliers du plus long au plus court, avec le pourcentage remboursé', () => {
    expect(cancellationTiersView(DEFAULT_CANCELLATION)).toEqual([
      { minHours: 24, maxHours: null, refundPercent: 100 },
      { minHours: 2, maxHours: 24, refundPercent: 90 },
      { minHours: 0, maxHours: 2, refundPercent: 50 },
    ]);
    // L'ordre de stockage ne compte pas.
    expect(cancellationTiersView({ tiers: [{ minHours: 0, penaltyPct: 100 }, { minHours: 12, penaltyPct: 0 }] })).toEqual([
      { minHours: 12, maxHours: null, refundPercent: 100 },
      { minHours: 0, maxHours: 12, refundPercent: 0 },
    ]);
  });
});
