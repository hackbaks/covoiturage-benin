import { CreateSavedSearchDto, buildCriteria, criteriaToParams } from './saved-searches.service';

const A = { lat: 6.37, lng: 2.39 };
const B = { lat: 6.49, lng: 2.62 };
const now = new Date('2026-10-13T06:00:00Z');
const dto = (o: object = {}) => ({ origin: A, destination: B, ...o }) as CreateSavedSearchDto;

describe('critères de recherche sauvegardée', () => {
  it('marque la recherche comme sauvegardée, avec des valeurs par défaut', () => {
    expect(buildCriteria(dto())).toEqual({ saved: true, alerts: true, origin: A, destination: B, seats: 1, radiusM: 1500, filters: {} });
  });
  it('conserve date, libellés, filtres définis et option d’alerte', () => {
    const c = buildCriteria(dto({ departAt: new Date('2026-10-14T07:00:00Z'), originLabel: 'Cotonou', filters: { maxFareXof: 2000, minRating: undefined }, alerts: false, seats: 2 }));
    expect(c).toMatchObject({ departAt: '2026-10-14T07:00:00.000Z', originLabel: 'Cotonou', filters: { maxFareXof: 2000 }, alerts: false, seats: 2 });
    expect(c.filters).not.toHaveProperty('minRating');
  });

  it('rejoue une recherche datée autour de l’heure choisie', () => {
    const p = criteriaToParams(buildCriteria(dto({ departAt: new Date('2026-10-13T09:00:00Z'), filters: { sort: 'price' } })), now)!;
    expect(p).toMatchObject({ windowMin: 90, seats: 1, sort: 'price', originLat: A.lat, destLng: B.lng });
    expect(p.departAt.toISOString()).toBe('2026-10-13T09:00:00.000Z');
  });
  it('sans date, regarde les 12 prochaines heures', () => {
    const p = criteriaToParams(buildCriteria(dto()), now)!;
    expect(p.departAt.toISOString()).toBe('2026-10-13T12:00:00.000Z');
    expect(p.windowMin).toBe(360);
  });
  it('renvoie null pour une recherche périmée ou à la date illisible', () => {
    expect(criteriaToParams(buildCriteria(dto({ departAt: new Date('2026-10-13T05:00:00Z') })), now)).toBeNull();
    expect(criteriaToParams({ ...buildCriteria(dto()), departAt: 'pas-une-date' }, now)).toBeNull();
  });
});
