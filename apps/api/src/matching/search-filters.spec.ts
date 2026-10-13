import { applyPostFilters, filterSql, pricing } from './search-filters';

const r = (tripId: string, o: { score?: number; at?: string; fare?: number | null; rating?: number | null }) => ({
  tripId,
  score: o.score ?? 80,
  departureAt: new Date(o.at ?? '2026-10-13T08:00:00Z'),
  fareXof: o.fare === undefined ? 1000 : o.fare,
  driver: { rating: o.rating === undefined ? 4 : o.rating },
});

describe('prix affiché', () => {
  it('multiplie le prix par le nombre de passagers', () => {
    expect(pricing(1200, 3)).toEqual({ farePerPassengerXof: 1200, totalFareXof: 3600 });
    expect(pricing(0, 2)).toEqual({ farePerPassengerXof: 0, totalFareXof: 0 });
    expect(pricing(null, 2)).toEqual({ farePerPassengerXof: null, totalFareXof: null });
  });
});

describe('filtres SQL', () => {
  it('ne produit rien sans filtre', () => {
    expect(filterSql({}).sql).toBe('');
  });
  it('lie toutes les valeurs comme paramètres (aucune concaténation)', () => {
    const hostile = 'x\'; DROP TABLE "Trip";--';
    const q = filterSql({ minFareXof: 500, maxFareXof: 2000, vehicleBrand: hostile, vehicleColor: 'Noir', verifiedOnly: true, arriveBefore: new Date('2026-10-13T10:00:00Z') });
    expect(q.sql).not.toContain('DROP');
    expect(q.sql).toContain('"identityStatus" = \'VERIFIED\'');
    expect(q.values).toEqual(expect.arrayContaining([500, 2000, hostile, 'Noir']));
  });
});

describe('filtre de note et tri', () => {
  const items = [
    r('a', { fare: 2000, at: '2026-10-13T09:00:00Z', score: 70, rating: 3.9 }),
    r('b', { fare: 1000, at: '2026-10-13T10:00:00Z', score: 90, rating: 4.5 }),
    r('c', { fare: null, at: '2026-10-13T08:00:00Z', score: 95, rating: null }),
  ];
  const order = (f: Parameters<typeof applyPostFilters>[1]) => applyPostFilters(items, f).map((x) => x.tripId);

  it('garde l’ordre de pertinence par défaut', () => expect(order({})).toEqual(['a', 'b', 'c']));
  it('trie par prix croissant, sans prix en dernier', () => expect(order({ sort: 'price' })).toEqual(['b', 'a', 'c']));
  it('trie par heure de départ', () => expect(order({ sort: 'time' })).toEqual(['c', 'a', 'b']));
  it('exclut les conducteurs sous la note minimale, et ceux sans évaluation', () => {
    expect(order({ minRating: 4 })).toEqual(['b']);
    expect(order({ minRating: 1 })).toEqual(['a', 'b']);
  });
  it('ne modifie pas la liste d’origine', () => {
    const copy = [...items];
    applyPostFilters(items, { sort: 'price', minRating: 4 });
    expect(items).toEqual(copy);
  });
});
