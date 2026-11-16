import { describe, expect, it } from 'vitest';
import { isBareScreen, isTabRoot, parentOf, screenTitle } from '@/lib/app-nav';

describe('navigation de l’espace connecté', () => {
  it('la barre du bas ne concerne que les quatre écrans racines', () => {
    for (const p of ['/app', '/app/reservations', '/app/conduire', '/app/profil', '/app/profil/']) expect(isTabRoot(p), p).toBe(true);
    for (const p of ['/app/recherche', '/app/trajet/1', '/app/paiement/9', '/app/conduire/trajets', '/app/notifications']) expect(isTabRoot(p), p).toBe(false);
  });

  it('la première prise de contact est plein cadre', () => {
    expect(isBareScreen('/app/bienvenue')).toBe(true);
    expect(isBareScreen('/app')).toBe(false);
  });

  it('chaque écran porte son propre titre, pas celui de son onglet', () => {
    expect(screenTitle('/app')).toBe('Accueil');
    expect(screenTitle('/app/recherche')).toBe('Rechercher');
    expect(screenTitle('/app/paiement/abc')).toBe('Paiement');
    expect(screenTitle('/app/conduire/trajets/nouveau')).toBe('Publier un trajet');
    expect(screenTitle('/app/conduire/trajet/7/modifier')).toBe('Modifier le trajet');
    expect(screenTitle('/app/notifications/preferences')).toBe('Préférences');
  });

  it('le bouton Retour mène à l’écran parent logique', () => {
    expect(parentOf('/app/paiement/abc')).toBe('/app/reservation/abc');
    expect(parentOf('/app/reservation/abc')).toBe('/app/reservations');
    expect(parentOf('/app/conduire/trajet/7/annuler')).toBe('/app/conduire/trajet/7');
    expect(parentOf('/app/conduire/trajet/7')).toBe('/app/conduire/trajets');
    expect(parentOf('/app/conduire/trajets')).toBe('/app/conduire');
    expect(parentOf('/app/recu/p1')).toBe('/app/transactions');
    expect(parentOf('/app/profil/modifier')).toBe('/app/profil');
    expect(parentOf('/app/inconnu')).toBe('/app');
  });
});
