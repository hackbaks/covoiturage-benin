import { useQuery } from '@tanstack/react-query';
import type { Me } from './api-types';
import { getMe } from './endpoints';

/**
 * Profil à compléter avant d'utiliser l'application : prénom, consentement et acceptation des textes à jour
 * (même règle que le mobile ; le serveur reste juge et refuse de toute façon les actions sensibles sans acceptation).
 */
export function needsOnboarding(user: Me | null | undefined): boolean {
  return !!user && (!user.firstName || !user.consentAt || user.legal?.memberUpToDate === false);
}

export const ME_KEY = ['me'] as const;

/** Utilisateur connecté (clé identique à celle du mobile). */
export function useMe() {
  return useQuery({ queryKey: ME_KEY, queryFn: getMe });
}
