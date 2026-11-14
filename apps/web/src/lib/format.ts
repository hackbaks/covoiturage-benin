/*
 * Copie de apps/mobile/src/lib/format.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
import type { BookingStatus, TripStatus, VerificationStatus } from './api-types';

/** « 1 600 FCFA » (séparateur insécable, sans dépendre d'Intl). */
export function formatXof(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return `${Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} FCFA`;
}

export function displayName(u: { firstName?: string | null; lastName?: string | null } | null | undefined, fallback = 'Utilisateur'): string {
  const name = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
  return name || fallback;
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '?'
  );
}

/**
 * Étiquette de compatibilité. C'est un score de COMPATIBILITÉ, pas une probabilité que le trajet ait lieu :
 * le libellé ne promet rien.
 */
export function compatibilityLabel(score: number): { text: string; tone: 'good' | 'ok' | 'low' } {
  if (score >= 85) return { text: 'Très compatible', tone: 'good' };
  if (score >= 70) return { text: 'Compatible', tone: 'ok' };
  return { text: 'Partiellement compatible', tone: 'low' };
}

export function formatRating(rating: number | null | undefined, count = 0): string {
  if (rating === null || rating === undefined || count === 0) return 'Nouveau';
  return `${rating.toFixed(1).replace('.', ',')} ★ (${count})`;
}

export const BOOKING_LABELS: Record<BookingStatus, string> = {
  AWAITING_PAYMENT: 'En attente de paiement',
  PENDING: 'En attente de réponse',
  ACCEPTED: 'Acceptée',
  REJECTED: 'Refusée',
  EXPIRED: 'Expirée',
  CANCELLED: 'Annulée',
};

export const TRIP_LABELS: Record<TripStatus, string> = {
  DRAFT: 'Brouillon',
  ARCHIVED: 'Archivé',
  SCHEDULED: 'Programmé',
  IN_PROGRESS: 'En cours',
  COMPLETED: 'Terminé',
  CANCELLED: 'Annulé',
};

export const VERIFICATION_LABELS: Record<VerificationStatus, string> = {
  SUBMITTED: 'Dossier envoyé',
  UNDER_REVIEW: 'En cours de vérification',
  VERIFIED: 'Vérifié',
  TO_COMPLETE: 'À compléter',
  REJECTED: 'Refusé',
};

export const DOCUMENT_LABELS: Record<string, string> = {
  ID_CARD: "Pièce d'identité",
  DRIVING_LICENSE: 'Permis de conduire',
  VEHICLE_REGISTRATION: 'Carte grise',
  INSURANCE: 'Assurance',
  PASSPORT: 'Passeport',
  TECHNICAL_INSPECTION: 'Contrôle technique',
  OTHER: 'Autre document',
};

export type Tone = 'good' | 'warn' | 'bad' | 'neutral';

export const bookingTone = (s: BookingStatus): Tone => ({ ACCEPTED: 'good', AWAITING_PAYMENT: 'warn', PENDING: 'warn', REJECTED: 'bad', EXPIRED: 'neutral', CANCELLED: 'bad' }[s] as Tone);
export const tripTone = (s: TripStatus): Tone => ({ DRAFT: 'neutral', ARCHIVED: 'neutral', SCHEDULED: 'warn', IN_PROGRESS: 'good', COMPLETED: 'neutral', CANCELLED: 'bad' }[s] as Tone);
export const verificationTone = (s: VerificationStatus): Tone =>
  ({ VERIFIED: 'good', SUBMITTED: 'warn', UNDER_REVIEW: 'warn', TO_COMPLETE: 'warn', REJECTED: 'bad' }[s] as Tone);

/** Un paragraphe de texte juridique qui commence par « - » est une puce : le tiret devient une vraie puce. */
export function paragraphLine(p: string): string {
  return p.startsWith('- ') ? `•  ${p.slice(2)}` : p;
}
