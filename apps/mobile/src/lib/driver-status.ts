import type { Tone } from './format';

/** Statuts du dossier conducteur calculés par l'API (`GET /drivers/me`, champ `status`). */
export type DriverStatus = 'DRAFT' | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'EXPIRED';

export const DRIVER_STATUS_LABEL: Record<DriverStatus, string> = {
  DRAFT: 'Brouillon',
  PENDING_REVIEW: 'En examen',
  APPROVED: 'Approuvé',
  REJECTED: 'Refusé',
  SUSPENDED: 'Suspendu',
  EXPIRED: 'Expiré',
};

export const DRIVER_STATUS_TONE: Record<DriverStatus, Tone> = {
  DRAFT: 'neutral',
  PENDING_REVIEW: 'warn',
  APPROVED: 'good',
  REJECTED: 'bad',
  SUSPENDED: 'bad',
  EXPIRED: 'warn',
};

/** Vrai quand le conducteur ne peut plus publier ni conduire (suspension par l'équipe ou pièce expirée). */
export const isDriverBlocked = (s: DriverStatus | undefined): boolean => s === 'SUSPENDED' || s === 'EXPIRED';
