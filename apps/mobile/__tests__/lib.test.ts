import { apiErrorMessage, isRetryable } from '../src/api/errors';
import { AxiosError } from 'axios';
import { formatDateTime, formatDay, formatDuration, formatRelativeDay, formatTime, fromWallClock, nextSlot, toWallClock, weekdaysLabel } from '../src/lib/datetime';
import { compatibilityLabel, displayName, formatRating, formatXof, initials } from '../src/lib/format';
import { formatPhone, isValidPhone, maskPhone, normalizePhone } from '../src/lib/phone';

describe('normalizePhone', () => {
  it.each([
    ['+229 01 97 00 00 00', '+22901970000 00'.replace(' ', '')],
    ['0197000000', '+2290197000000'],
    ['01 97 00 00 00', '+2290197000000'],
    ['00229 0197000000', '+2290197000000'],
    ['229 0197000000', '+2290197000000'],
    ['97000000', '+2290197000000'], // ancien format à 8 chiffres
    ['+33 6 12 34 56 78', '+33612345678'], // numéro étranger saisi en entier
  ])('%s → %s', (input, expected) => {
    expect(normalizePhone(input)).toBe(expected);
  });

  it.each(['', '   ', 'abc', '0197', '019700000000000', '97a00000', '+0123', '12345678901'])('refuse « %s »', (input) => {
    expect(normalizePhone(input)).toBeNull();
  });

  it('produit toujours un numéro accepté par l’API', () => {
    for (const s of ['0197000000', '97000000', '+229 01 97 00 00 00']) expect(isValidPhone(normalizePhone(s)!)).toBe(true);
  });
});

describe('formatPhone / maskPhone', () => {
  it('groupe les chiffres', () => {
    expect(formatPhone('+2290197000000')).toBe('+229 01 97 00 00 00');
    expect(formatPhone('+33612345678')).toBe('+33612345678');
  });
  it('masque le milieu du numéro', () => {
    expect(maskPhone('+2290197000042')).toBe('+229 •• •• •• 42');
  });
});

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

describe('apiErrorMessage', () => {
  const axiosError = (status: number | null, data?: unknown, code?: string) =>
    Object.assign(new AxiosError('x', code), { response: status ? { status, data } : undefined, isAxiosError: true });

  it('reprend le message de l’API quand il est utile', () => {
    expect(apiErrorMessage(axiosError(409, { message: 'Plus assez de places sur ce trajet' }))).toBe('Plus assez de places sur ce trajet');
    expect(apiErrorMessage(axiosError(400, { message: ['phone invalide', 'code requis'] }))).toBe('phone invalide · code requis');
    expect(apiErrorMessage(axiosError(403, { message: 'Publication impossible', reasons: ['Dossier non vérifié'] }))).toBe('Publication impossible · Dossier non vérifié');
  });

  it('remplace les messages génériques de NestJS par un texte clair', () => {
    expect(apiErrorMessage(axiosError(403, { message: 'Forbidden' }))).toContain('droit');
    expect(apiErrorMessage(axiosError(404, { message: 'Not Found' }))).toContain("n'existe plus");
    expect(apiErrorMessage(axiosError(429, { message: 'ThrottlerException: Too Many Requests' }))).toContain('Trop de tentatives');
  });

  it('distingue l’absence de réseau d’un délai dépassé, sans jargon', () => {
    expect(apiErrorMessage(axiosError(null))).toContain('Pas de connexion');
    expect(apiErrorMessage(axiosError(null, undefined, 'ECONNABORTED'))).toContain('trop de temps');
  });

  it('ne laisse jamais passer une erreur inconnue', () => {
    expect(apiErrorMessage(new Error('TypeError: x is undefined'))).toBe('Une erreur est survenue. Réessayez dans un instant.');
    expect(apiErrorMessage('boom')).not.toContain('boom');
  });

  it('seules les pannes (réseau, 5xx) méritent une nouvelle tentative automatique', () => {
    expect(isRetryable(axiosError(null))).toBe(true);
    expect(isRetryable(axiosError(503))).toBe(true);
    expect(isRetryable(axiosError(404))).toBe(false);
    expect(isRetryable(axiosError(409))).toBe(false);
  });
});
