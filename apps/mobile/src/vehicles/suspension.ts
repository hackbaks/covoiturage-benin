import type { CancelledTripItem, DriverDocumentView, DriverSuspensionCause, SuspensionCancelledTrips, TripCancelReason } from '../api/stage8-vehicles';
import { formatDate } from '../lib/datetime';
import { DOCUMENT_LABELS, formatXof } from '../lib/format';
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

/** « Suspendu le 15/02/2026 » : date de début de la suspension en cours, absente si l'API ne la connaît pas. */
export const suspendedLine = (suspendedAt: string | null | undefined): string | null => (suspendedAt ? `Suspendu le ${formatDate(suspendedAt)}` : null);

/** Motif saisi par l'équipe (texte libre) ; vide ou absent : rien n'est affiché. */
export function reasonLine(reason: string | null | undefined): string | null {
  const text = reason?.trim();
  return text ? `Motif : ${text}` : null;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

export const cancelledTripsCount = (n: number): string => plural(n, 'trajet annulé', 'trajets annulés');
export const refundedPassengersLine = (n: number): string => plural(n, 'passager remboursé', 'passagers remboursés');

/** Détail du bilan de la suspension : trajets annulés, passagers remboursés, frais restitués (jamais de montant inventé). */
export function cancellationsDetail(c: SuspensionCancelledTrips): string[] {
  if (c.count === 0) return ['Aucun trajet à venir n’a été annulé.'];
  const lines = [cancelledTripsCount(c.count), refundedPassengersLine(c.refundedPassengers)];
  if (c.refundedXof > 0) lines.push(`Frais restitués : ${formatXof(c.refundedXof)}`);
  return lines;
}

/** Cause lisible d'un trajet annulé par blocage du compte. */
export function cancelCauseLabel(reason: TripCancelReason | null | undefined): string {
  if (reason === 'DOCUMENT_EXPIRED') return 'Annulé : pièce expirée';
  if (reason === 'DRIVER_SUSPENDED') return 'Annulé : compte suspendu';
  return 'Annulé';
}

/** Ligne de remboursement d'un trajet annulé : « 2 passagers remboursés · Frais restitués : 4 000 FCFA », ou rien à restituer. */
export function tripRefundLine(t: Pick<CancelledTripItem, 'refundedPassengers' | 'refundedXof'>): string {
  const n = t.refundedPassengers ?? 0;
  if (n === 0) return 'Aucun passager à rembourser';
  const xof = t.refundedXof ?? 0;
  return xof > 0 ? `${refundedPassengersLine(n)} · Frais restitués : ${formatXof(xof)}` : refundedPassengersLine(n);
}
