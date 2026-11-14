import { describe, expect, it } from 'vitest';
import { INCIDENT_CATEGORIES, mentionsCappedFee, paymentTone, preferenceLabels } from '@/lib/labels';
import { activeFilterCount, arriveBeforeIso, EMPTY_FILTERS, filterError, mergePlaceSuggestions, parseHm, savedFilters, savedSearchTitle, toFilterParams } from '@/lib/search';
import { readMobile, toWebImports, webBody } from './helpers/mobile-parity';

describe('copie fidèle des modules du mobile (libellés, recherche)', () => {
  it.each(['labels', 'search'])('lib/%s.ts', (name) => {
    expect(webBody(`lib/${name}.ts`)).toBe(toWebImports(readMobile(`lib/${name}.ts`)));
  });
});

// ---- Tests du mobile repris tels quels

describe('recherche : filtres', () => {
  const departAt = new Date('2026-03-10T05:00:00Z');
  it('lit une heure HH:MM', () => {
    expect(parseHm('08:30')).toBe(510);
    expect(parseHm('8h05')).toBe(485);
    expect(parseHm('25:00')).toBeNull();
    expect(parseHm('midi')).toBeNull();
  });
  it('place l’heure d’arrivée le jour du départ, heure du Bénin', () => {
    expect(arriveBeforeIso('08:30', departAt)).toBe('2026-03-10T07:30:00.000Z');
    expect(arriveBeforeIso('xx', departAt)).toBeUndefined();
  });
  it('convertit les filtres saisis en paramètres d’API', () => {
    const params = toFilterParams({ ...EMPTY_FILTERS, minFare: '500', maxFare: '2 000', minRating: 4, vehicleBrand: ' Toyota ', verifiedOnly: true, arriveBefore: '09:00', sort: 'price' }, departAt);
    expect(params).toMatchObject({ minFareXof: 500, maxFareXof: 2000, minRating: 4, vehicleBrand: 'Toyota', verifiedOnly: true, sort: 'price' });
    expect(params.arriveBefore?.toISOString()).toBe('2026-03-10T08:00:00.000Z');
    expect(toFilterParams(EMPTY_FILTERS, departAt)).toEqual({});
    expect(savedFilters(params)).not.toHaveProperty('arriveBefore');
  });
  it('signale les saisies invalides et compte les filtres actifs', () => {
    expect(filterError({ ...EMPTY_FILTERS, minFare: 'abc' })).toContain('minimal');
    expect(filterError({ ...EMPTY_FILTERS, maxFare: '1,5' })).toContain('maximal');
    expect(filterError({ ...EMPTY_FILTERS, minFare: '900', maxFare: '100' })).toContain('dépasse');
    expect(filterError({ ...EMPTY_FILTERS, arriveBefore: '99' })).toContain('Heure');
    expect(filterError(EMPTY_FILTERS)).toBeNull();
    expect(activeFilterCount({ ...EMPTY_FILTERS, minFare: '500', verifiedOnly: true })).toBe(2);
  });
  it('fusionne les suggestions sans doublon, points de rendez-vous d’abord', () => {
    const merged = mergePlaceSuggestions([{ label: 'Cotonou', location: { lat: 1, lng: 2 } }, { label: 'Calavi' }], [{ label: 'cotonou', kind: 'FREQUENT', trips: 4 }, { label: 'Gare', kind: 'MEETING_POINT', lat: 6.3, lng: 2.4 }]);
    expect(merged.map((m) => m.label)).toEqual(['cotonou', 'Gare', 'Calavi']);
    expect(merged[1].location).toEqual({ lat: 6.3, lng: 2.4 });
  });
  it('titre d’une recherche sauvegardée', () => {
    const base = { id: 's', createdAt: '', criteria: { origin: { lat: 0, lng: 0 }, destination: { lat: 0, lng: 0 }, seats: 1, radiusM: 1500, alerts: true, filters: {} } };
    expect(savedSearchTitle({ ...base, name: 'Travail' })).toBe('Travail');
    expect(savedSearchTitle({ ...base, name: null, criteria: { ...base.criteria, originLabel: 'A', destinationLabel: 'B' } })).toBe('A → B');
    expect(savedSearchTitle({ ...base, name: null })).toBe('Recherche sauvegardée');
  });
});


describe('libellés', () => {
  it('décrit les préférences renseignées seulement', () => {
    expect(preferenceLabels(null)).toEqual([]);
    expect(preferenceLabels({})).toEqual([]);
    expect(preferenceLabels({ smoking: false, music: 'LOW', pets: true, luggage: 'SMALL', conversation: 'QUIET', airConditioning: true })).toEqual([
      'Non-fumeur', 'Musique douce', 'Animaux acceptés', 'Petits bagages', 'Trajet calme', 'Climatisation',
    ]);
  });
  it('détecte un texte juridique qui parle encore de participation plafonnée', () => {
    expect(mentionsCappedFee(['La participation ne peut excéder le montant maximal affiché.'])).toBe(true);
    expect(mentionsCappedFee(['- Ma participation ne dépasse pas le plafond affiché.'])).toBe(true);
    expect(mentionsCappedFee(['Le prix est fixé librement.'])).toBe(false);
  });
  it('couvre les catégories d’incident de FEATURES.md et teinte les statuts de paiement', () => {
    expect(INCIDENT_CATEGORIES).toHaveLength(8);
    expect(paymentTone('HELD')).toBe('good');
    expect(paymentTone('FAILED')).toBe('bad');
    expect(paymentTone('DISPUTED')).toBe('warn');
    expect(paymentTone('REFUNDED')).toBe('neutral');
  });
});

