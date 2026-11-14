/*
 * Copie de apps/mobile/src/lib/labels.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
import type { IdentityStatus, IncidentCategory, IncidentSeverity, IncidentStatus, TripPreferences, VehicleVerification } from './api-types';
import type { Tone } from './format';

export const MUSIC_LABELS = { NONE: 'Pas de musique', LOW: 'Musique douce', ANY: 'Musique libre' } as const;
export const LUGGAGE_LABELS = { NONE: 'Sans bagage', SMALL: 'Petits bagages', LARGE: 'Gros bagages' } as const;
export const CONVERSATION_LABELS = { QUIET: 'Trajet calme', CHAT: 'Discussion bienvenue', ANY: 'Peu importe' } as const;

/** Préférences du trajet sous forme d'étiquettes lisibles (une préférence non renseignée n'apparaît pas). */
export function preferenceLabels(p: TripPreferences | null | undefined): string[] {
  if (!p) return [];
  const out: string[] = [];
  if (p.smoking !== undefined) out.push(p.smoking ? 'Fumeurs acceptés' : 'Non-fumeur');
  if (p.music) out.push(MUSIC_LABELS[p.music]);
  if (p.pets !== undefined) out.push(p.pets ? 'Animaux acceptés' : 'Pas d’animaux');
  if (p.luggage) out.push(LUGGAGE_LABELS[p.luggage]);
  if (p.conversation) out.push(CONVERSATION_LABELS[p.conversation]);
  if (p.airConditioning !== undefined) out.push(p.airConditioning ? 'Climatisation' : 'Sans climatisation');
  return out;
}

export const IDENTITY_LABELS: Record<IdentityStatus, string> = { NONE: 'Non vérifiée', PENDING: 'En cours de vérification', VERIFIED: 'Identité vérifiée', REJECTED: 'Refusée' };
export const identityTone = (s: IdentityStatus): Tone => ({ NONE: 'neutral', PENDING: 'warn', VERIFIED: 'good', REJECTED: 'bad' }[s] as Tone);

export const VEHICLE_VERIFICATION_LABELS: Record<VehicleVerification, string> = { PENDING: 'En attente de vérification', VERIFIED: 'Véhicule vérifié', REJECTED: 'Refusé' };
export const vehicleTone = (s: VehicleVerification): Tone => ({ PENDING: 'warn', VERIFIED: 'good', REJECTED: 'bad' }[s] as Tone);

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  PENDING: 'En cours', HELD: 'Paiement reçu (en sécurité)', FAILED: 'Échoué', REFUNDED: 'Remboursé', PARTIALLY_REFUNDED: 'Remboursé en partie',
  RELEASED: 'Reversé au conducteur', DISPUTED: 'En litige', DONE: 'Effectué', PAID: 'Versé', FROZEN: 'Gelé',
};
export function paymentTone(status: string): Tone {
  if (['HELD', 'DONE', 'PAID', 'RELEASED'].includes(status)) return 'good';
  if (['FAILED'].includes(status)) return 'bad';
  if (['PENDING', 'DISPUTED', 'FROZEN', 'PARTIALLY_REFUNDED'].includes(status)) return 'warn';
  return 'neutral';
}

export const TRANSACTION_TYPE_LABELS = { PAYMENT: 'Paiement', REFUND: 'Remboursement', PAYOUT: 'Reversement' } as const;

export const INCIDENT_CATEGORIES: { value: IncidentCategory; label: string }[] = [
  { value: 'BEHAVIOR', label: 'Comportement inapproprié' },
  { value: 'FRAUD', label: 'Fraude présumée' },
  { value: 'SAFETY', label: 'Sécurité' },
  { value: 'PAYMENT', label: 'Problème de paiement' },
  { value: 'BOOKING_DISPUTE', label: 'Désaccord sur la réservation' },
  { value: 'VEHICLE_CONDITION', label: 'Véhicule en mauvais état' },
  { value: 'GPS', label: 'Localisation défaillante' },
  { value: 'OTHER', label: 'Autre' },
];
export const INCIDENT_SEVERITIES: { value: IncidentSeverity; label: string }[] = [
  { value: 'LOW', label: 'Faible' },
  { value: 'MEDIUM', label: 'Moyenne' },
  { value: 'CRITICAL', label: 'Critique' },
];
export const INCIDENT_STATUS_LABELS: Record<IncidentStatus, string> = { OPEN: 'Reçu', WAITING_DETAILS: 'En attente de détails', IN_REVIEW: 'En cours d’examen', RESOLVED: 'Résolu', DISMISSED: 'Classé sans suite' };
export const incidentTone = (s: IncidentStatus): Tone => ({ OPEN: 'neutral', WAITING_DETAILS: 'warn', IN_REVIEW: 'warn', RESOLVED: 'good', DISMISSED: 'neutral' }[s] as Tone);

/** Libellés des types de notification (pour les préférences). */
export const NOTIFICATION_TYPES: { type: string; label: string }[] = [
  { type: 'BOOKING', label: 'Réservations' },
  { type: 'PAYMENT', label: 'Paiements et remboursements' },
  { type: 'TRIP', label: 'Trajets (modification, départ, annulation)' },
  { type: 'REPLACEMENT', label: 'Trajets de remplacement' },
  { type: 'REVIEW', label: 'Évaluations' },
  { type: 'INCIDENT', label: 'Suivi des incidents' },
];

export const CRITERIA_LABELS: Record<string, string> = {
  punctuality: 'Ponctualité', respect: 'Comportement', commitment: 'Respect des engagements', communication: 'Communication', tripQuality: 'Qualité du trajet', driving: 'Conduite',
};

/** Un texte juridique qui évoque encore une participation plafonnée doit être signalé « à actualiser ». */
export function mentionsCappedFee(paragraphs: string[]): boolean {
  return paragraphs.some((p) => /plafond|montant maximal|ne peut (?:pas )?exc[ée]der/i.test(p));
}
