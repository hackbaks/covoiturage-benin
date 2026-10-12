import { describe, expect, it } from 'vitest';
import { errorMessage, messageOf } from '../errors';

describe('messageOf', () => {
  it('lit une chaîne, une liste de validations ou un objet avec raisons', () => {
    expect(messageOf({ message: 'Dossier incomplet' })).toBe('Dossier incomplet');
    expect(messageOf({ message: ['phone invalide', 'code requis'] })).toBe('phone invalide · code requis');
    expect(messageOf({ message: 'Publication impossible', reasons: ['Dossier non vérifié', 'Aucun véhicule'] })).toBe(
      'Publication impossible · Dossier non vérifié · Aucun véhicule',
    );
  });

  it("ne renvoie jamais de trace ou d'objet brut", () => {
    expect(messageOf({ stack: 'Error at ...' })).toBe('Une erreur est survenue. Réessayez.');
    expect(messageOf(null, 'x')).toBe('x');
    expect(messageOf(42)).toBe('Une erreur est survenue. Réessayez.');
  });

  it('tronque les messages démesurés', () => {
    expect(messageOf({ message: 'a'.repeat(1000) }).length).toBe(300);
  });
});

describe('errorMessage', () => {
  it("préfère le message de l'API", () => {
    expect(errorMessage(409, { message: 'Plus assez de places sur ce trajet' })).toBe('Plus assez de places sur ce trajet');
  });

  it('remplace les messages génériques de NestJS par un texte utile', () => {
    expect(errorMessage(403, { message: 'Forbidden', statusCode: 403 })).toContain('droits');
    expect(errorMessage(404, { message: 'Not Found' })).toBe('Élément introuvable.');
    expect(errorMessage(409, null)).toContain('plus possible');
    expect(errorMessage(500, null)).toContain('Réessayez');
    expect(errorMessage(429, { message: 'ThrottlerException: Too Many Requests' })).toBe('Trop de demandes. Patientez un instant.');
  });
});
