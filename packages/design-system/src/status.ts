import type { StatusTone } from './tokens';

/**
 * États métier et teinte associée. Un état se compose toujours d'une couleur ET d'un libellé (jamais la couleur seule).
 * Les états viennent de la spécification « canvas » (profil, annonce) et de la spécification « Inter » (réservation).
 */
export const statusTone = {
  // Profil et conformité
  verified: 'success',
  pending: 'neutral',
  expired: 'warning',
  reported: 'warning',
  blocked: 'danger',
  // Annonce
  full: 'info',
  // Réservation
  requested: 'neutral',
  confirmed: 'success',
  refused: 'danger',
  cancelled: 'neutral',
  completed: 'info',
  timedOut: 'warning',
} as const satisfies Record<string, StatusTone>;

export type BusinessStatus = keyof typeof statusTone;

export const statusLabel: Record<BusinessStatus, string> = {
  verified: 'Vérifié',
  pending: 'En attente',
  expired: 'Expiré',
  reported: 'Signalé',
  blocked: 'Bloqué',
  full: 'Complet',
  requested: 'Demandé',
  confirmed: 'Confirmé',
  refused: 'Refusé',
  cancelled: 'Annulé',
  completed: 'Terminé',
  timedOut: 'Sans réponse',
};
