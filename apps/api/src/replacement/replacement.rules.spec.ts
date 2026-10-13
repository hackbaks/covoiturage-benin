import { computeAmounts } from '../payments/money';
import { MAX_OFFERS, endOfBeninDay, offerExpiry, planTransfer, sameBeninDay, searchWindow, selectCandidates } from './replacement.rules';

const policy = { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' } as const;
// 08:00 UTC = 09:00 au Bénin
const at = (h: number, day = 1) => new Date(Date.UTC(2026, 5, day, h));

describe('jour du Bénin', () => {
  it('termine la journée à minuit heure locale (23:00 UTC)', () => {
    expect(endOfBeninDay(at(8)).toISOString()).toBe('2026-06-01T22:59:59.999Z');
    expect(endOfBeninDay(at(23)).toISOString()).toBe('2026-06-02T22:59:59.999Z'); // 00:00 locale = jour suivant
  });
  it('compare les dates en heure locale', () => {
    expect(sameBeninDay(at(8), at(22))).toBe(true);
    expect(sameBeninDay(at(22), at(23))).toBe(false);
  });
});

describe('plage de recherche', () => {
  it('va du départ initial à la fin du jour, jamais avant maintenant', () => {
    const w = searchWindow(at(8), at(6))!;
    const from = w.departAt.getTime() - w.windowMin * 60_000;
    const to = w.departAt.getTime() + w.windowMin * 60_000;
    expect(from).toBeLessThanOrEqual(at(8).getTime());
    expect(from).toBeGreaterThan(at(8).getTime() - 120_000);
    expect(to).toBeGreaterThanOrEqual(endOfBeninDay(at(8)).getTime());
    expect(searchWindow(at(8), at(10))!.departAt.getTime()).toBeGreaterThan(at(10).getTime());
  });
  it('est vide quand la journée est terminée', () => {
    expect(searchWindow(at(8), at(23))).toBeNull();
  });
});

describe('expiration des propositions', () => {
  it('N heures après la création, sans dépasser 24 h après le départ initial', () => {
    expect(offerExpiry(at(6), 6, at(8))).toEqual(at(12));
    expect(offerExpiry(at(6), 100, at(8))).toEqual(at(8, 2));
  });
});

describe('sélection des candidats', () => {
  const base = { originalTripId: 't0', originalDeparture: at(8), seats: 1, excludeTripIds: new Set<string>(), freeOnly: false };
  const trip = (id: string, hour: number, extra: Partial<{ seatsAvailable: number; fareXof: number | null }> = {}) => ({
    tripId: id, departureAt: at(hour), seatsAvailable: 2, fareXof: 1000, ...extra,
  });
  it('écarte le même trajet, les départs plus tôt, un autre jour et les places insuffisantes', () => {
    const out = selectCandidates(
      [trip('t0', 9), trip('early', 7), trip('tomorrow', 9, {}), trip('full', 10, { seatsAvailable: 0 }), trip('ok', 10)].map((t) => (t.tripId === 'tomorrow' ? { ...t, departureAt: at(9, 2) } : t)),
      base,
    );
    expect(out.map((t) => t.tripId)).toEqual(['ok']);
  });
  it('limite à trois propositions et écarte les trajets déjà réservés', () => {
    const many = ['a', 'b', 'c', 'd', 'e'].map((id) => trip(id, 10));
    expect(selectCandidates(many, base)).toHaveLength(MAX_OFFERS);
    expect(selectCandidates(many, { ...base, excludeTripIds: new Set(['a']) }).map((t) => t.tripId)).toEqual(['b', 'c', 'd']);
  });
  it('depuis une réservation gratuite, ne propose que des trajets gratuits', () => {
    const out = selectCandidates([trip('paid', 10), trip('free', 10, { fareXof: 0 }), trip('null', 10, { fareXof: null })], { ...base, freeOnly: true });
    expect(out.map((t) => t.tripId)).toEqual(['free', 'null']);
  });
});

describe('sort du paiement', () => {
  const paid = computeAmounts(1000, 1, policy);
  it('gratuit des deux côtés : rien à déplacer', () => {
    expect(planTransfer(null, null)).toEqual({ kind: 'FREE' });
  });
  it('gratuit vers payant : refusé, jamais de prélèvement implicite', () => {
    expect(planTransfer(null, paid).kind).toBe('NOT_ALLOWED');
  });
  it('payant vers gratuit : remboursement intégral', () => {
    expect(planTransfer(paid, null).kind).toBe('REFUND_ALL');
  });
  it('mêmes montants : le paiement suit la réservation', () => {
    expect(planTransfer(paid, computeAmounts(1000, 1, policy))).toMatchObject({ kind: 'MOVE', adjustment: { kind: 'NONE' } });
  });
  it('trajet plus cher : complément, trajet moins cher : remboursement de la différence', () => {
    expect(planTransfer(paid, computeAmounts(1500, 1, policy))).toMatchObject({ adjustment: { kind: 'CHARGE', amountXof: 500 } });
    expect(planTransfer(paid, computeAmounts(600, 1, policy))).toMatchObject({ adjustment: { kind: 'REFUND', amountXof: 400 } });
  });
});
