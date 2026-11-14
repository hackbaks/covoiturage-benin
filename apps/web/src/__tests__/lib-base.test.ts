import { describe, expect, it } from 'vitest';
import { formatDateTime, formatDay, formatDuration, formatRelativeDay, formatTime, fromWallClock, nextSlot, toWallClock, weekdaysLabel } from '@/lib/datetime';
import { FALLBACK_EMERGENCY_NUMBERS, telUrl } from '@/lib/emergency';
import { compatibilityLabel, displayName, formatRating, formatXof, initials } from '@/lib/format';
import { isValidPlate, parseFrDate, parseXof, vehicleError } from '@/lib/input';
import { readMobile, toWebImports, webBody } from './helpers/mobile-parity';

/** Aucune dérive : chaque module web est identique à celui du mobile (hors chemins d'import). */
describe('copie fidèle des modules du mobile', () => {
  it.each(['format', 'input', 'datetime', 'countdown', 'emergency', 'phone'])('lib/%s.ts', (name) => {
    expect(webBody(`lib/${name}.ts`)).toBe(toWebImports(readMobile(`lib/${name}.ts`)).replace(/from '\.\.\/api\/types'/g, "from './api-types'"));
  });
});

// ---- Tests du mobile repris tels quels (dates, libellés, saisies, urgence)
describe('dates en heure du Bénin', () => {
  const iso = '2026-10-13T06:30:00Z'; // 07:30 au Bénin

  it('affiche l’heure locale (UTC+1) quel que soit le fuseau de l’appareil', () => {
    expect(formatTime(iso)).toBe('07:30');
    expect(formatDay(iso)).toBe('mar. 13 oct.');
    expect(formatDateTime(iso)).toBe('mar. 13 oct. · 07:30');
  });

  it('gère le passage de minuit local', () => {
    expect(formatDateTime('2026-10-12T23:30:00Z')).toBe('mar. 13 oct. · 00:30');
  });

  it('tolère les valeurs absentes ou illisibles', () => {
    expect(formatDateTime(null)).toBe('—');
    expect(formatDateTime('pas une date')).toBe('—');
  });

  it('dit « Aujourd’hui » et « Demain » selon le jour du Bénin', () => {
    const now = new Date('2026-10-13T05:00:00Z'); // 06:00 le 13
    expect(formatRelativeDay('2026-10-13T20:00:00Z', now)).toBe("Aujourd'hui");
    expect(formatRelativeDay('2026-10-14T06:00:00Z', now)).toBe('Demain');
    expect(formatRelativeDay('2026-10-20T06:00:00Z', now)).toBe('mar. 20 oct.');
  });

  it('un départ à 23h30 UTC est déjà « demain » au Bénin', () => {
    expect(formatRelativeDay('2026-10-13T23:30:00Z', new Date('2026-10-13T10:00:00Z'))).toBe('Demain');
  });

  it('compose une heure choisie dans les sélecteurs comme une heure du Bénin, aller-retour', () => {
    const picked = fromWallClock(new Date(2026, 9, 13), new Date(2000, 0, 1, 7, 30));
    expect(picked.toISOString()).toBe('2026-10-13T06:30:00.000Z');
    const back = toWallClock(picked);
    expect([back.date.getFullYear(), back.date.getMonth(), back.date.getDate(), back.time.getHours(), back.time.getMinutes()]).toEqual([2026, 9, 13, 7, 30]);
  });

  it('propose un créneau arrondi au quart d’heure, dans le futur', () => {
    const slot = nextSlot(new Date('2026-10-13T06:07:00Z'), 30);
    expect(slot.toISOString()).toBe('2026-10-13T06:45:00.000Z');
    expect(slot.getTime()).toBeGreaterThan(new Date('2026-10-13T06:30:00Z').getTime());
  });
});

describe('libellés', () => {
  it('jours de la semaine', () => {
    expect(weekdaysLabel([5, 3, 1, 2, 4])).toBe('Du lundi au vendredi');
    expect(weekdaysLabel([1, 2, 3, 4, 5, 6, 7])).toBe('Tous les jours');
    expect(weekdaysLabel([6, 1])).toBe('Lun, Sam');
  });
  it('durées', () => {
    expect(formatDuration(45)).toBe('45 min');
    expect(formatDuration(65)).toBe('1 h 05');
    expect(formatDuration(120)).toBe('2 h');
  });
  it('montants', () => {
    expect(formatXof(1600)).toBe('1 600 FCFA');
    expect(formatXof(300)).toBe('300 FCFA');
    expect(formatXof(null)).toBe('—');
  });
  it('noms et initiales', () => {
    expect(displayName({ firstName: 'Awa', lastName: 'K.' })).toBe('Awa K.');
    expect(displayName(null)).toBe('Utilisateur');
    expect(initials('Awa Koffi')).toBe('AK');
    expect(initials('')).toBe('?');
  });
  it('note du conducteur : un conducteur sans avis est « Nouveau »', () => {
    expect(formatRating(null, 0)).toBe('Nouveau');
    expect(formatRating(4.5, 0)).toBe('Nouveau');
    expect(formatRating(4.5, 12)).toBe('4,5 ★ (12)');
  });
  it('la compatibilité ne promet rien : trois niveaux seulement', () => {
    expect(compatibilityLabel(92).tone).toBe('good');
    expect(compatibilityLabel(75).tone).toBe('ok');
    expect(compatibilityLabel(50).text).toBe('Partiellement compatible');
  });
});


describe('parseFrDate', () => {
  it('lit une date française et la place en fin de journée, heure du Bénin', () => {
    expect(parseFrDate('31/12/2027')).toBe('2027-12-31T22:59:00.000Z');
    expect(parseFrDate('1.2.2027')).toBe('2027-02-01T22:59:00.000Z');
  });
  it('refuse les dates qui n’existent pas ou mal écrites', () => {
    for (const bad of ['31/02/2027', '00/01/2027', '12/13/2027', '2027-12-31', 'demain', '', '1/1/27']) expect(parseFrDate(bad)).toBeNull();
  });
});

describe('saisies', () => {
  it('plaque : mêmes règles que l’API', () => {
    expect(isValidPlate('AB 1234 RB')).toBe(true);
    expect(isValidPlate('ab')).toBe(false);
    expect(isValidPlate('AB;1234')).toBe(false);
  });
  it('montant en FCFA', () => {
    expect(parseXof('1 500')).toBe(1500);
    expect(parseXof('1 500')).toBe(1500);
    expect(parseXof('15,50')).toBeNull();
    expect(parseXof('abc')).toBeNull();
    expect(parseXof('')).toBeNull();
  });
  it('véhicule', () => {
    const ok = { plate: 'AB 1234', brand: 'Toyota', model: 'Yaris', color: 'Blanc', seats: 3 };
    expect(vehicleError(ok)).toBeNull();
    expect(vehicleError({ ...ok, brand: ' ' })).toContain('obligatoires');
    expect(vehicleError({ ...ok, seats: 0 })).toContain('places');
    expect(vehicleError({ ...ok, plate: '!!' })).toContain('Plaque');
  });
});

describe('urgence', () => {
  it('ne compose que de vrais numéros', () => {
    expect(telUrl('117')).toBe('tel:117');
    expect(telUrl('+229 21 30 00 00')).toBe('tel:+22921300000');
    expect(telUrl('117;rm -rf')).toBeNull();
    expect(telUrl('')).toBeNull();
    expect(telUrl('tel:117')).toBeNull();
  });
  it('dispose de numéros de repli utilisables hors ligne', () => {
    expect(FALLBACK_EMERGENCY_NUMBERS.length).toBeGreaterThanOrEqual(3);
    for (const n of FALLBACK_EMERGENCY_NUMBERS) expect(telUrl(n.number)).not.toBeNull();
  });
});
