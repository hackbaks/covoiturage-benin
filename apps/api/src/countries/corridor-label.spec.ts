import { corridorLabel, corridorRef } from './corridor-label';
import { parseHypotheticalRequirements } from './countries.service';

describe('libellé de corridor', () => {
  const c = { id: 'c1', originCity: { name: 'Cotonou' }, destinationCity: { name: 'Parakou' } };
  it('« Origine → Destination », null sans corridor', () => {
    expect(corridorLabel(c)).toBe('Cotonou → Parakou');
    expect(corridorRef(c)).toEqual({ id: 'c1', label: 'Cotonou → Parakou' });
    expect(corridorRef(null)).toBeNull();
  });
});

describe('corps de l’aperçu de blocage', () => {
  const ok = { driver: ['ID_CARD'], vehicle: [], expiryRequired: [] };
  it('accepte une politique valide, sans version', () => {
    expect(parseHypotheticalRequirements(ok)).toEqual(ok);
  });
  it.each([
    [{}], [null], [{ ...ok, driver: [] }], [{ ...ok, driver: ['INSURANCE'] }], [{ ...ok, vehicle: ['ID_CARD'] }],
    [{ ...ok, driver: ['ID_CARD', 'ID_CARD'] }], [{ ...ok, expiryRequired: ['X'] }],
  ])('refuse %j', (body) => {
    expect(() => parseHypotheticalRequirements(body)).toThrow();
  });
});
