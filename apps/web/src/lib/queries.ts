import { useQuery } from '@tanstack/react-query';
import type { DriverProfile, Me } from './api-types';
import { getDriver, getMe } from './endpoints';
import { ApiError } from './errors';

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

export const DRIVER_KEY = ['driver'] as const;

/**
 * Profil conducteur : `null` tant que l'utilisateur n'a pas déposé de candidature (404, ou 403 pour un compte sans accès conducteur),
 * comme sur le mobile ; toute autre erreur reste une erreur.
 */
export const fetchDriver = (): Promise<DriverProfile | null> =>
  getDriver().catch((e: unknown) => {
    if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
    throw e;
  });

export function useDriver(enabled = true) {
  return useQuery({ queryKey: DRIVER_KEY, enabled, queryFn: fetchDriver });
}
