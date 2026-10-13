import { TripStatus } from '@prisma/client';

/** Statuts qui n'apparaissent jamais dans la recherche ni pour les autres utilisateurs. */
export const HIDDEN_STATUSES: readonly TripStatus[] = ['DRAFT', 'ARCHIVED'];
/** Statuts qu'un conducteur peut archiver à la main (trajet terminé ou annulé). */
const ARCHIVABLE: readonly TripStatus[] = ['COMPLETED', 'CANCELLED'];
export const DAY_MS = 86_400_000;

export type TripPhase = 'DRAFT' | 'UPCOMING' | 'IN_PROGRESS' | 'PAST' | 'ARCHIVED';

/** « Complet » : trajet publié dont toutes les places sont réservées. */
export function isFull(t: { status: TripStatus; seatsAvailable: number }): boolean {
  return t.status === 'SCHEDULED' && t.seatsAvailable <= 0;
}

export function phaseOf(t: { status: TripStatus; departureAt: Date }, now = new Date()): TripPhase {
  if (t.status === 'DRAFT') return 'DRAFT';
  if (t.status === 'ARCHIVED') return 'ARCHIVED';
  if (t.status === 'IN_PROGRESS') return 'IN_PROGRESS';
  if (t.status === 'COMPLETED' || t.status === 'CANCELLED') return 'PAST';
  return t.departureAt.getTime() < now.getTime() ? 'PAST' : 'UPCOMING';
}

/** Trajet archivable à la main : terminé, annulé, ou publié/brouillon dont la date est passée. */
export function isArchivable(t: { status: TripStatus; departureAt: Date }, now = new Date()): boolean {
  if (ARCHIVABLE.includes(t.status)) return true;
  return (t.status === 'SCHEDULED' || t.status === 'DRAFT') && t.departureAt.getTime() < now.getTime();
}

/** Seuls un brouillon et un trajet publié peuvent être supprimés. */
export function isDeletable(status: TripStatus): boolean {
  return status === 'DRAFT' || status === 'SCHEDULED';
}

export function cutoff(now: Date, days: number): Date {
  return new Date(now.getTime() - days * DAY_MS);
}

/** Dernière date de départ visible dans la recherche (durée de visibilité configurable). */
export function visibleUntil(now: Date, days: number): Date {
  return new Date(now.getTime() + days * DAY_MS);
}

/** Ajoute le champ calculé `full` et la phase à un trajet. */
export function withDerived<T extends { status: TripStatus; seatsAvailable: number; departureAt: Date }>(t: T, now = new Date()) {
  return { ...t, full: isFull(t), phase: phaseOf(t, now) };
}

/**
 * Machine à états d'un trajet. Aucun retour en arrière : un trajet terminé, annulé ou archivé ne redevient jamais actif
 * (seul un administrateur peut corriger une anomalie, par une opération explicite et auditée).
 */
export const TRIP_TRANSITIONS: Record<TripStatus, TripStatus[]> = {
  DRAFT: ['SCHEDULED', 'ARCHIVED'],
  SCHEDULED: ['IN_PROGRESS', 'CANCELLED', 'ARCHIVED'],
  IN_PROGRESS: ['COMPLETED'],
  COMPLETED: ['ARCHIVED'],
  CANCELLED: ['ARCHIVED'],
  ARCHIVED: [],
};

export function canTripTransition(from: TripStatus, to: TripStatus): boolean {
  return TRIP_TRANSITIONS[from].includes(to);
}
