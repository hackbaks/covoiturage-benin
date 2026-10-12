import { Candidate, SearchQuery, estimateDetourMin, rankCandidates, rejectionReason, scoreCandidate } from './scoring';

const desiredAt = new Date('2026-10-13T07:00:00Z');
const q: SearchQuery = { desiredAt, windowMin: 60, seats: 1, maxWalkM: 1500, directDistanceM: 30_000 };

const base: Candidate = {
  tripId: 't1',
  departureAt: desiredAt,
  seatsAvailable: 3,
  maxDetourMin: 10,
  distOriginM: 0,
  distDestM: 0,
  fracOrigin: 0,
  fracDest: 1,
  routeLengthM: 30_000,
  hasRoute: true,
  driverRating: 5,
  driverCancelRate: 0,
};
const c = (o: Partial<Candidate>): Candidate => ({ ...base, ...o });

describe('rejectionReason (filtres bloquants)', () => {
  it('accepte un trajet parfaitement compatible', () => {
    expect(rejectionReason(base, q)).toBeNull();
  });
  it('rejette si pas assez de places', () => {
    expect(rejectionReason(c({ seatsAvailable: 1 }), { ...q, seats: 2 })).toBe('places insuffisantes');
  });
  it('rejette si trop loin de l’itinéraire', () => {
    expect(rejectionReason(c({ distOriginM: 2000 }), q)).toBe('trop éloigné du trajet');
  });
  it('rejette le sens inverse', () => {
    expect(rejectionReason(c({ fracOrigin: 0.8, fracDest: 0.2 }), q)).toBe('sens de circulation incompatible');
  });
  it('rejette hors plage horaire', () => {
    expect(rejectionReason(c({ departureAt: new Date('2026-10-13T09:00:00Z') }), q)).toBe('hors de la plage horaire');
  });
  it('rejette un détour supérieur à celui accepté', () => {
    expect(rejectionReason(c({ distOriginM: 1400, distDestM: 1400, maxDetourMin: 5 }), q)).toBe('détour trop important');
  });
});

describe('scoreCandidate', () => {
  it('donne 100 à un trajet idéal', () => {
    expect(scoreCandidate(base, q).score).toBe(100);
  });

  it('un détour nul n’est pas pénalisé, un détour proche du maximum l’est', () => {
    const near = scoreCandidate(c({ distOriginM: 350, distDestM: 350 }), q); // ~4 min
    expect(near.factors.find((f) => f.code === 'detour')!.value).toBeLessThan(1);
    expect(near.score).toBeLessThan(100);
  });

  it('un départ décalé baisse le score proportionnellement', () => {
    const late = scoreCandidate(c({ departureAt: new Date('2026-10-13T07:30:00Z') }), q);
    expect(late.factors.find((f) => f.code === 'time')!.value).toBeCloseTo(0.5);
  });

  it('explique chaque facteur en français', () => {
    const r = scoreCandidate(c({ distOriginM: 300, driverRating: null }), q);
    expect(r.factors).toHaveLength(6);
    expect(r.factors.every((f) => f.label.length > 0)).toBe(true);
    expect(r.factors.find((f) => f.code === 'reliability')!.label).toContain('Nouveau conducteur');
  });

  it('pénalise les conducteurs qui annulent souvent', () => {
    const good = scoreCandidate(base, q).score;
    const bad = scoreCandidate(c({ driverCancelRate: 0.8 }), q).score;
    expect(bad).toBeLessThan(good);
  });
});

describe('rankCandidates', () => {
  it('exclut les inéligibles et trie par score décroissant', () => {
    const ranked = rankCandidates(
      [
        c({ tripId: 'ok-loin', distOriginM: 900, distDestM: 900, maxDetourMin: 30 }),
        c({ tripId: 'parfait' }),
        c({ tripId: 'sens-inverse', fracOrigin: 0.9, fracDest: 0.1 }),
      ],
      q,
    );
    expect(ranked.map((r) => r.tripId)).toEqual(['parfait', 'ok-loin']);
  });

  it('départage à score égal par la proximité de l’horaire', () => {
    const ranked = rankCandidates(
      [
        c({ tripId: 'tard', departureAt: new Date('2026-10-13T07:20:00Z'), seatsAvailable: 3 }),
        c({ tripId: 'tot', departureAt: new Date('2026-10-13T06:40:00Z'), seatsAvailable: 3 }),
      ],
      q,
    );
    expect(ranked[0].score).toBe(ranked[1].score);
  });
});

describe('estimateDetourMin', () => {
  it('estime le détour aller-retour', () => {
    expect(estimateDetourMin(500, 500)).toBe(6);
    expect(estimateDetourMin(0, 0)).toBe(0);
  });
});
