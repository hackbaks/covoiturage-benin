import { describe, expect, it } from 'vitest';
import { canAccess, itemForPath, navFor, type AdminRole } from '../roles';
import {
  blocksImmediately, buildDocumentPolicy, countrySettingValue, describeCommission, describeSettingValue, documentDiff, filterCorridors,
  parseEffectiveFrom, parseFareCap, parseSettingSection, sameCity, tierLines, validateCity, validateCountry, validateDocumentPolicy, versionStates,
} from '../stage8-config-logic';
import type { CorridorRow } from '../stage8-config-api';

const form = (entries: [string, string][]) => {
  const f = new FormData();
  for (const [k, v] of entries) f.append(k, v);
  return f;
};

describe('validateCountry', () => {
  const ok = { isoCode: 'BJ', name: 'Bénin', currencyCode: 'XOF', timezone: 'Africa/Porto-Novo' };
  it('accepte un pays valide', () => expect(validateCountry(ok, true)).toBeNull());
  it('exige un code ISO à deux majuscules à la création seulement', () => {
    expect(validateCountry({ ...ok, isoCode: 'bj1' }, true)).toMatch(/code ISO/);
    expect(validateCountry({ ...ok, isoCode: '' }, false)).toBeNull();
  });
  it('refuse une devise à décimales, un nom vide et un fuseau inconnu', () => {
    expect(validateCountry({ ...ok, currencyCode: 'EUR' }, true)).toMatch(/devise/);
    expect(validateCountry({ ...ok, name: ' ' }, true)).toMatch(/nom/);
    expect(validateCountry({ ...ok, timezone: 'Mars/Olympus' }, true)).toMatch(/fuseau/);
  });
});

describe('validateCity', () => {
  it('contrôle nom et coordonnées', () => {
    expect(validateCity('Cotonou', 6.37, 2.39)).toBeNull();
    expect(validateCity('', 6, 2)).toMatch(/nom/);
    expect(validateCity('X', 91, 2)).toMatch(/latitude/);
    expect(validateCity('X', 6, Number.NaN)).toMatch(/longitude/);
  });
});

describe('corridors', () => {
  it('détecte départ = arrivée', () => {
    expect(sameCity('a', 'a')).toBe(true);
    expect(sameCity('a', 'b')).toBe(false);
    expect(sameCity('', '')).toBe(false);
  });
  it('plafond : vide = aucun, entier borné sinon', () => {
    expect(parseFareCap('')).toEqual({ value: null, error: null });
    expect(parseFareCap(' 3 500 ').value).toBe(3500);
    expect(parseFareCap('0').value).toBe(0);
    expect(parseFareCap('12.5').error).toMatch(/entier/);
    expect(parseFareCap('-1').error).toMatch(/entier/);
    expect(parseFareCap('1000001').error).toMatch(/entier/);
  });
  it('filtre par statut', () => {
    const rows = [{ id: '1', status: 'ACTIVE' }, { id: '2', status: 'INACTIVE' }] as CorridorRow[];
    expect(filterCorridors(rows, 'ACTIVE').map((r) => r.id)).toEqual(['1']);
    expect(filterCorridors(rows, undefined)).toHaveLength(2);
  });
});

describe('réglages par pays', () => {
  it('fare.cap : prix vide = null, bornes contrôlées', () => {
    expect(countrySettingValue('fare.cap', form([['enabled', 'true'], ['perKmXof', '40'], ['marginPct', '20']]))).toEqual({ enabled: true, perKmXof: 40, marginPct: 20 });
    expect(countrySettingValue('fare.cap', form([['enabled', 'false'], ['perKmXof', ''], ['marginPct', '0']]))).toEqual({ enabled: false, perKmXof: null, marginPct: 0 });
    expect(() => countrySettingValue('fare.cap', form([['enabled', 'true'], ['perKmXof', '0'], ['marginPct', '10']]))).toThrow(/Prix maximum/);
  });
  it('booléen, rayon et limites', () => {
    expect(countrySettingValue('corridors.required', form([['value', 'true']]))).toBe(true);
    expect(countrySettingValue('corridors.radiusKm', form([['value', '15']]))).toBe(15);
    expect(() => countrySettingValue('corridors.radiusKm', form([['value', '1']]))).toThrow();
    expect(() => countrySettingValue('limits.tripsPer24h', form([['value', '51']]))).toThrow();
    expect(() => countrySettingValue('inconnu', form([]))).toThrow(/inconnu/);
  });
  it('décrit les valeurs et choisit une section sûre', () => {
    expect(describeSettingValue('fare.cap', { enabled: true, perKmXof: 40, marginPct: 20 })).toContain('Activé');
    expect(describeSettingValue('corridors.required', false)).toBe('Non');
    expect(describeSettingValue('corridors.radiusKm', undefined)).toBe('—');
    expect(parseSettingSection('limites')).toBe('limites');
    expect(parseSettingSection('piratage')).toBe('prix');
  });
});

describe('pièces exigées', () => {
  const current = { version: 3, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] };
  it('construit la version suivante en ignorant les types non admis et les doublons', () => {
    const p = buildDocumentPolicy(3, form([['driver', 'ID_CARD'], ['driver', 'ID_CARD'], ['driver', 'INSURANCE'], ['vehicle', 'INSURANCE'], ['expiryRequired', 'INSURANCE'], ['expiryRequired', 'PASSPORT']]));
    expect(p).toEqual({ version: 4, driver: ['ID_CARD'], vehicle: ['INSURANCE'], expiryRequired: ['INSURANCE'] });
  });
  it('exige au moins une pièce du conducteur', () => {
    expect(validateDocumentPolicy({ version: 1, driver: [], vehicle: [], expiryRequired: [] })).toMatch(/conducteur/);
    expect(validateDocumentPolicy(current)).toBeNull();
  });
  it('une pièce ajoutée bloque immédiatement, une pièce retirée non', () => {
    const added = documentDiff(current, { ...current, vehicle: [...current.vehicle, 'TECHNICAL_INSPECTION'] });
    expect(added.added).toEqual(['Contrôle technique (véhicule)']);
    expect(blocksImmediately(added)).toBe(true);
    const removed = documentDiff(current, { ...current, driver: ['ID_CARD'] });
    expect(removed.removed).toEqual(['Permis de conduire (conducteur)']);
    expect(blocksImmediately(removed)).toBe(false);
    expect(blocksImmediately(documentDiff(current, { ...current, expiryRequired: ['INSURANCE', 'ID_CARD'] }))).toBe(true);
  });
});

describe('versions des règles financières', () => {
  const v = (version: number, effectiveFrom: string) => ({ version, effectiveFrom });
  const now = new Date('2026-10-20T12:00:00Z');
  it('en vigueur = la plus récente déjà effective ; programmée = dans le futur', () => {
    const s = versionStates([v(1, '2026-01-01T00:00:00Z'), v(2, '2026-09-01T00:00:00Z'), v(3, '2026-12-01T00:00:00Z')], now);
    expect(s.get(1)).toBe('PAST');
    expect(s.get(2)).toBe('IN_FORCE');
    expect(s.get(3)).toBe('SCHEDULED');
  });
  it('sans version effective, aucune n’est en vigueur', () => {
    expect(versionStates([v(1, '2027-01-01T00:00:00Z')], now).get(1)).toBe('SCHEDULED');
  });
  it('décrit les paliers en phrases', () => {
    const lines = tierLines([{ minHours: 0, penaltyPct: 100 }, { minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 50 }]);
    expect(lines).toEqual([
      '24 h ou plus avant le départ : 100 % remboursé (pénalité 0 %)',
      'entre 2 h et 24 h avant le départ : 50 % remboursé (pénalité 50 %)',
      'moins de 2 h avant le départ : 0 % remboursé (pénalité 100 %)',
    ]);
  });
  it('décrit une commission', () => {
    expect(describeCommission({ mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' })).toBe('10 % du prix, payée par le conducteur');
    expect(describeCommission({ mode: 'FIXED', value: 200, chargedTo: 'PASSENGER' })).toContain('par réservation');
  });
});

describe('date d’effet', () => {
  const now = new Date('2026-10-20T12:00:00Z');
  it('vide = maintenant', () => expect(parseEffectiveFrom('', now)).toEqual({ iso: undefined, error: null }));
  it('convertit l’heure du Bénin (UTC+1)', () => expect(parseEffectiveFrom('2026-11-01T09:30', now).iso).toBe('2026-11-01T08:30:00.000Z'));
  it('refuse le passé, au-delà d’un an et un format invalide', () => {
    expect(parseEffectiveFrom('2026-10-01T09:30', now).error).toMatch(/passé/);
    expect(parseEffectiveFrom('2028-10-01T09:30', now).error).toMatch(/un an/);
    expect(parseEffectiveFrom('demain', now).error).toMatch(/invalide/);
  });
});

describe('accès par rôle (A23)', () => {
  const labels = (role: AdminRole) => navFor(role).map((i) => i.label);
  const NEW = ['Pays', 'Corridors', 'Réglages par pays', 'Pièces exigées'];
  it('le super-administrateur voit les entrées de configuration', () => expect(labels('SUPER_ADMIN')).toEqual(expect.arrayContaining(NEW)));
  it('aucun autre rôle ne les voit ni n’accède aux pages', () => {
    for (const role of ['SUPPORT', 'VERIFICATION', 'MODERATION', 'FINANCE'] as AdminRole[]) {
      for (const l of NEW) expect(labels(role)).not.toContain(l);
      for (const path of ['/pays', '/pays/nouveau', '/pays/abc', '/pays/villes', '/corridors', '/corridors/nouveau', '/corridors/abc', '/reglages-pays', '/pieces-exigees']) {
        expect(canAccess(role, itemForPath(path)!)).toBe(false);
      }
    }
  });
  it('l’historique des versions suit le droit Finance (+ super-administrateur)', () => {
    for (const path of ['/finance/commission/versions', '/finance/annulation/versions']) {
      expect(canAccess('FINANCE', itemForPath(path)!)).toBe(true);
      expect(canAccess('SUPER_ADMIN', itemForPath(path)!)).toBe(true);
      for (const role of ['SUPPORT', 'VERIFICATION', 'MODERATION'] as AdminRole[]) expect(canAccess(role, itemForPath(path)!)).toBe(false);
    }
  });
});
