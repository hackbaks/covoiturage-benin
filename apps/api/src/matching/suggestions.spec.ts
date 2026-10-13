import { mergeSuggestions, normalizeQuery, toLikePattern } from './suggestions.service';

describe('suggestions de lieux', () => {
  it('borne et nettoie la saisie', () => {
    expect(normalizeQuery('  Cotonou   Ganhi ')).toBe('Cotonou Ganhi');
    expect(normalizeQuery('a')).toBeNull();
    expect(normalizeQuery(undefined)).toBeNull();
    expect(normalizeQuery('x'.repeat(61))).toBeNull();
    expect(normalizeQuery('x'.repeat(60))).toHaveLength(60);
  });
  it('échappe les jokers LIKE', () => {
    expect(toLikePattern('100%_sûr\\')).toBe('%100\\%\\_sûr\\\\%');
  });
  it('fusionne sans doublons (casse ignorée) en gardant le premier', () => {
    const out = mergeSuggestions(
      [{ label: 'Gare de Cotonou', kind: 'MEETING_POINT' }],
      [{ label: 'gare de cotonou', kind: 'FREQUENT' }, { label: 'Ganhi', kind: 'FREQUENT' }],
    );
    expect(out.map((s) => `${s.label}/${s.kind}`)).toEqual(['Gare de Cotonou/MEETING_POINT', 'Ganhi/FREQUENT']);
  });
});
