import type { IdentityStatus, IncidentCategory, IncidentSeverity, IncidentStatus, TripPreferences, VehicleVerification } from '../api/types';
import { cancelCauseMessage, isSuspensionCause, parseCancelCause } from '../booking/cancelCause';
import type { IconName } from '../ui/components';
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

/** Libellé court, icône (Feather) et teinte de chaque type de notification émis par l'API (`notifications/templates.ts`). */
export const NOTIFICATION_META: Record<string, { label: string; icon: IconName; tone: Tone }> = {
  BOOKING_REQUESTED: { label: 'Demande de place', icon: 'user-plus', tone: 'warn' },
  BOOKING_ACCEPTED: { label: 'Réservation acceptée', icon: 'check-circle', tone: 'good' },
  BOOKING_REJECTED: { label: 'Demande refusée', icon: 'x-circle', tone: 'bad' },
  BOOKING_EXPIRED: { label: 'Demande expirée', icon: 'clock', tone: 'neutral' },
  BOOKING_CANCELLED: { label: 'Réservation annulée', icon: 'x-circle', tone: 'bad' },
  BOOKING_SEATS_CHANGED: { label: 'Places modifiées', icon: 'users', tone: 'neutral' },
  BOOKING_TRANSFERRED_IN: { label: 'Nouveau passager', icon: 'log-in', tone: 'good' },
  BOOKING_TRANSFERRED_OUT: { label: 'Passager transféré', icon: 'log-out', tone: 'neutral' },
  TRIP_CANCELLED: { label: 'Trajet annulé', icon: 'alert-triangle', tone: 'bad' },
  TRIP_REMINDER: { label: 'Départ bientôt', icon: 'clock', tone: 'warn' },
  TRIP_STARTED: { label: 'Trajet démarré', icon: 'navigation', tone: 'good' },
  REVIEW_REQUEST: { label: 'Évaluation', icon: 'star', tone: 'neutral' },
  NEW_MESSAGE: { label: 'Message', icon: 'message-circle', tone: 'neutral' },
  DRIVER_VERIFIED: { label: 'Dossier validé', icon: 'check-circle', tone: 'good' },
  DRIVER_TO_COMPLETE: { label: 'Dossier à compléter', icon: 'file-text', tone: 'warn' },
  DRIVER_REJECTED: { label: 'Dossier refusé', icon: 'x-circle', tone: 'bad' },
  IDENTITY_VERIFIED: { label: 'Identité vérifiée', icon: 'user-check', tone: 'good' },
  IDENTITY_REJECTED: { label: 'Identité non validée', icon: 'user-x', tone: 'bad' },
  VEHICLE_VERIFIED: { label: 'Véhicule vérifié', icon: 'truck', tone: 'good' },
  VEHICLE_REJECTED: { label: 'Véhicule non validé', icon: 'truck', tone: 'bad' },
  VEHICLE_DOCUMENTS_REQUIRED: { label: 'Pièces du véhicule à fournir', icon: 'file-text', tone: 'warn' },
  DRIVER_TRIPS_CANCELLED: { label: 'Trajets annulés', icon: 'alert-triangle', tone: 'bad' },
  DOCUMENT_VERIFIED: { label: 'Pièce validée', icon: 'check-circle', tone: 'good' },
  DOCUMENT_REJECTED: { label: 'Pièce refusée', icon: 'x-circle', tone: 'bad' },
  DOCUMENT_EXPIRING: { label: 'Pièce bientôt expirée', icon: 'clock', tone: 'warn' },
  DOCUMENT_EXPIRED: { label: 'Pièce expirée', icon: 'alert-triangle', tone: 'bad' },
  EMERGENCY_ALERT: { label: 'Urgence', icon: 'alert-octagon', tone: 'bad' },
  PAYMENT_CONFIRMED: { label: 'Paiement confirmé', icon: 'credit-card', tone: 'good' },
  PAYMENT_FAILED: { label: 'Paiement échoué', icon: 'credit-card', tone: 'bad' },
  PAYMENT_EXPIRED: { label: 'Paiement non effectué', icon: 'credit-card', tone: 'warn' },
  REFUND_DONE: { label: 'Remboursement', icon: 'rotate-ccw', tone: 'good' },
  PAYOUT_RECEIVED: { label: 'Reversement', icon: 'dollar-sign', tone: 'good' },
  PAYMENT_DISPUTED: { label: 'Paiement en litige', icon: 'alert-circle', tone: 'warn' },
  ALERT_TRIP_AVAILABLE: { label: 'Alerte de recherche', icon: 'bell', tone: 'good' },
  REPLACEMENT_OFFERED: { label: 'Trajets de remplacement', icon: 'repeat', tone: 'warn' },
  REPLACEMENT_NO_ALTERNATIVE: { label: 'Aucun remplacement', icon: 'rotate-ccw', tone: 'warn' },
  REPLACEMENT_REFUND: { label: 'Remboursement', icon: 'rotate-ccw', tone: 'good' },
  REPLACEMENT_TRANSFERRED: { label: 'Réservation transférée', icon: 'repeat', tone: 'good' },
  REPLACEMENT_TOPUP_DONE: { label: 'Complément payé', icon: 'credit-card', tone: 'neutral' },
  INCIDENT_RECEIVED: { label: 'Incident enregistré', icon: 'flag', tone: 'neutral' },
  INCIDENT_UPDATED: { label: 'Suivi d’incident', icon: 'flag', tone: 'neutral' },
  INCIDENT_MESSAGE: { label: 'Message sur un incident', icon: 'message-circle', tone: 'neutral' },
  ADMIN_MESSAGE: { label: 'Message de l’équipe', icon: 'mail', tone: 'neutral' },
};

const FALLBACK_META = { label: 'Notification', icon: 'bell' as IconName, tone: 'neutral' as Tone };
export const notificationMeta = (type: string) => NOTIFICATION_META[type] ?? FALLBACK_META;

/** Ligne complémentaire d'une notification d'annulation : la cause, dite sans accuser (rien pour une annulation ordinaire par le conducteur). */
export function notificationExtraLine(type: string, payload: Record<string, unknown> | undefined): string | null {
  if (type !== 'TRIP_CANCELLED') return null;
  const cause = parseCancelCause(payload?.cause);
  return isSuspensionCause(cause) || cause === 'ADMIN' ? cancelCauseMessage(cause) : null;
}

/**
 * Groupes de types pour les préférences : un interrupteur par groupe désactive les types « désactivables » du groupe.
 * Les types toujours envoyés (paiement, remboursement, rappel de départ, urgence, annulation par le conducteur) ne figurent
 * pas ici et n'ont pas d'interrupteur : la liste des types désactivables vient de l'API (`mutableTypes`).
 */
export const NOTIFICATION_GROUPS: { key: string; label: string; hint?: string; types: string[] }[] = [
  { key: 'booking', label: 'Réservations', types: ['BOOKING_REQUESTED', 'BOOKING_ACCEPTED', 'BOOKING_REJECTED', 'BOOKING_EXPIRED', 'BOOKING_SEATS_CHANGED', 'BOOKING_TRANSFERRED_IN', 'BOOKING_TRANSFERRED_OUT'] },
  { key: 'trip', label: 'Départ des trajets', types: ['TRIP_STARTED'] },
  { key: 'replacement', label: 'Trajets de remplacement', types: ['REPLACEMENT_OFFERED', 'REPLACEMENT_TRANSFERRED', 'REPLACEMENT_TOPUP_DONE'] },
  { key: 'messages', label: 'Messages', types: ['NEW_MESSAGE'] },
  { key: 'review', label: 'Évaluations', types: ['REVIEW_REQUEST'] },
  { key: 'alerts', label: 'Alertes de recherche', types: ['ALERT_TRIP_AVAILABLE'] },
  { key: 'incident', label: 'Suivi des incidents', types: ['INCIDENT_RECEIVED', 'INCIDENT_UPDATED', 'INCIDENT_MESSAGE'] },
  { key: 'driver', label: 'Dossier conducteur et identité', types: ['DRIVER_VERIFIED', 'DRIVER_TO_COMPLETE', 'DRIVER_REJECTED', 'IDENTITY_VERIFIED', 'IDENTITY_REJECTED'] },
  { key: 'documents', label: 'Pièces et véhicule', types: ['DOCUMENT_VERIFIED', 'DOCUMENT_REJECTED', 'DOCUMENT_EXPIRING', 'VEHICLE_VERIFIED', 'VEHICLE_REJECTED', 'VEHICLE_DOCUMENTS_REQUIRED'] },
  { key: 'suspension', label: 'Suspension du compte conducteur', hint: 'Ces messages te préviennent d’une suspension et de ses conséquences : nous te conseillons de les garder.', types: ['DOCUMENT_EXPIRED', 'DRIVER_TRIPS_CANCELLED'] },
  { key: 'team', label: 'Messages de l’équipe', types: ['ADMIN_MESSAGE'] },
];

/** Types toujours envoyés par l'API (repli si la réponse ne les liste pas). */
export const ALWAYS_DELIVERED_FALLBACK = ['PAYMENT_CONFIRMED', 'PAYMENT_FAILED', 'PAYMENT_EXPIRED', 'PAYMENT_DISPUTED', 'REFUND_DONE', 'PAYOUT_RECEIVED', 'TRIP_REMINDER', 'EMERGENCY_ALERT', 'TRIP_CANCELLED', 'REPLACEMENT_NO_ALTERNATIVE', 'REPLACEMENT_REFUND'];

/**
 * Groupes affichés = types de chaque groupe que l'API accepte de désactiver ; les types désactivables hors groupe vont dans
 * « Autres notifications ». Sans liste de l'API, on se rabat sur les groupes moins les types toujours envoyés.
 */
export function mutableGroups(mutable: string[] | null): { key: string; label: string; hint?: string; types: string[] }[] {
  const allowed = mutable ?? NOTIFICATION_GROUPS.flatMap((g) => g.types).filter((t) => !ALWAYS_DELIVERED_FALLBACK.includes(t));
  const groups = NOTIFICATION_GROUPS.map((g) => ({ ...g, types: g.types.filter((t) => allowed.includes(t)) })).filter((g) => g.types.length > 0);
  const known = new Set(NOTIFICATION_GROUPS.flatMap((g) => g.types));
  const others = allowed.filter((t) => !known.has(t) && !ALWAYS_DELIVERED_FALLBACK.includes(t));
  return others.length ? [...groups, { key: 'other', label: 'Autres notifications', types: others }] : groups;
}

export const CRITERIA_LABELS: Record<string, string> = {
  punctuality: 'Ponctualité', respect: 'Comportement', commitment: 'Respect des engagements', communication: 'Communication', tripQuality: 'Qualité du trajet', driving: 'Conduite',
};

/** Un texte juridique qui évoque encore une participation plafonnée doit être signalé « à actualiser ». */
export function mentionsCappedFee(paragraphs: string[]): boolean {
  return paragraphs.some((p) => /plafond|montant maximal|ne peut (?:pas )?exc[ée]der/i.test(p));
}
