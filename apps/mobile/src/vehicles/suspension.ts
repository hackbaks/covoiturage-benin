import type { DriverDocumentView, DriverSuspensionCause } from '../api/stage8-vehicles';
import { formatDate } from '../lib/datetime';
import { DOCUMENT_LABELS } from '../lib/format';
import type { DriverStatus } from '../lib/driver-status';

/** Titre de l'écran selon le statut du dossier (la cause vient de `suspendedFor` : ADMIN ou DOCUMENT_EXPIRED). */
export function suspensionTitle(status: DriverStatus): string {
  return status === 'EXPIRED' ? 'Pièce expirée : compte bloqué' : 'Compte suspendu';
}

/** Cause affichée. L'API n'envoie pas de motif détaillé pour une suspension décidée par l'équipe : on ne l'invente pas. */
export function suspensionCause(cause: DriverSuspensionCause | null | undefined, status: DriverStatus): string {
  if (cause === 'DOCUMENT_EXPIRED' || status === 'EXPIRED') return 'Une pièce obligatoire de ton dossier est arrivée à expiration.';
  return 'Ton compte conducteur a été suspendu par l’équipe.';
}

export interface ExpiredDocument {
  id: string;
  label: string;
  /** Plaque du véhicule pour une pièce de véhicule. */
  plate?: string;
  expiresAt: string;
}

/** Pièces dont la date d'expiration est passée (hors refusées et hors renouvelées), les plus anciennes d'abord. */
export function expiredDocuments(docs: readonly DriverDocumentView[], plates: Readonly<Record<string, string>>, now: Date = new Date()): ExpiredDocument[] {
  return docs
    .filter((d): d is DriverDocumentView & { expiresAt: string } => !!d.expiresAt && d.status !== 'REJECTED' && new Date(d.expiresAt) <= now)
    // Une pièce renouvelée (même type, même véhicule, encore valable) remplace l'ancienne.
    .filter((d) => !docs.some((o) => o.id !== d.id && o.type === d.type && o.vehicleId === d.vehicleId && o.status !== 'REJECTED' && (!o.expiresAt || new Date(o.expiresAt) > now)))
    .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
    .map((d) => ({ id: d.id, label: DOCUMENT_LABELS[d.type] ?? d.type, plate: d.vehicleId ? plates[d.vehicleId] : undefined, expiresAt: d.expiresAt }));
}

export const expiredLine = (e: ExpiredDocument): string => `${e.label}${e.plate ? ` (${e.plate})` : ''} : expirée le ${formatDate(e.expiresAt)}`;
