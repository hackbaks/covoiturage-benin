import { describe, expect, it } from 'vitest';
import { ApiError, errorMessage, isRetryable, messageFromBody } from '@/lib/errors';
import { formatPhone, isValidPhone, maskPhone, normalizePhone } from '@/lib/phone';

describe('Numéros béninois', () => {
  it('normalise les formes saisies (10 chiffres, ancien format à 8 chiffres, indicatif)', () => {
    expect(normalizePhone('01 97 00 00 00')).toBe('+2290197000000');
    expect(normalizePhone('97000000')).toBe('+2290197000000');
    expect(normalizePhone('00229 0197000000')).toBe('+2290197000000');
    expect(normalizePhone('+229 01 97 00 00 00')).toBe('+2290197000000');
    expect(normalizePhone('+33612345678')).toBe('+33612345678');
  });

  it('refuse ce qui n’est pas un numéro', () => {
    for (const v of ['', 'abc', '12345', '0197-00-00-0x']) expect(normalizePhone(v)).toBeNull();
  });

  it('valide, formate et masque', () => {
    expect(isValidPhone('+2290197000000')).toBe(true);
    expect(isValidPhone('0197000000')).toBe(false);
    expect(formatPhone('+2290197000000')).toBe('+229 01 97 00 00 00');
    expect(maskPhone('+2290197000000')).toBe('+229 •• •• •• 00');
  });
});

describe('Messages d’erreur', () => {
  it('affiche le message de l’API quand il est lisible', () => {
    expect(messageFromBody(400, { message: 'Code incorrect' })).toBe('Code incorrect');
    expect(messageFromBody(400, { message: ['Prénom requis', 'Quartier requis'] })).toBe('Prénom requis · Quartier requis');
    expect(messageFromBody(409, { message: 'Plus de place', reasons: ['Trajet complet'] })).toBe('Plus de place · Trajet complet');
  });

  it('masque les messages techniques de NestJS', () => {
    expect(messageFromBody(403, { message: 'Forbidden' })).toBe("Vous n'avez pas le droit de faire cela.");
    expect(messageFromBody(429, { message: 'ThrottlerException: Too Many Requests' })).toBe('Trop de tentatives. Patientez un instant.');
    expect(messageFromBody(418, null)).toBe('Une erreur est survenue. Réessayez dans un instant.');
  });

  it('distingue les erreurs à retenter', () => {
    expect(isRetryable(new ApiError(0, 'réseau'))).toBe(true);
    expect(isRetryable(new ApiError(503, ''))).toBe(true);
    expect(isRetryable(new ApiError(400, ''))).toBe(false);
    expect(isRetryable(new Error('x'))).toBe(false);
    expect(errorMessage(new ApiError(400, 'Bon message'))).toBe('Bon message');
    expect(errorMessage(new Error('technique'))).toBe('Une erreur est survenue. Réessayez dans un instant.');
  });
});

describe('Messages d’un serveur injoignable ou trop lent', () => {
  it('502 et 504 ont un message lisible', () => {
    expect(messageFromBody(502, null)).toBe('Le serveur est injoignable. Vérifie ta connexion puis réessaie.');
    expect(messageFromBody(504, null)).toBe('Le serveur met trop de temps à répondre. Réessaie.');
  });
});
