const TZ = 'Africa/Porto-Novo';

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short', timeZone: TZ }).format(d);
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: TZ }).format(d);
}

/** Pourcentage lisible ; `null` (aucune donnée) s'affiche « — » et non « 0 % ». */
export function formatRate(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${Math.round(value * 1000) / 10} %`;
}

export function formatXof(value: number | null | undefined): string {
  return value === null || value === undefined ? '—' : `${new Intl.NumberFormat('fr-FR').format(value)} FCFA`;
}

export const STATUS_LABELS: Record<string, string> = {
  SUBMITTED: 'Soumis', UNDER_REVIEW: 'En cours de vérification', VERIFIED: 'Vérifié', TO_COMPLETE: 'À compléter', REJECTED: 'Refusé',
  ACTIVE: 'Actif', SUSPENDED: 'Suspendu', DELETED: 'Supprimé',
  SCHEDULED: 'Programmé', IN_PROGRESS: 'En cours', COMPLETED: 'Terminé', CANCELLED: 'Annulé',
  PENDING: 'En attente', ACCEPTED: 'Accepté', EXPIRED: 'Expiré',
  OPEN: 'Ouvert', IN_REVIEW: "En cours d'examen", RESOLVED: 'Traité', DISMISSED: 'Classé', ACTIONED: 'Sanctionné',
  // Trajets
  DRAFT: 'Brouillon', ARCHIVED: 'Archivé', FULL: 'Complet',
  // Paiements, remboursements, reversements
  HELD: 'En séquestre', FAILED: 'Échoué', REFUNDED: 'Remboursé', PARTIALLY_REFUNDED: 'Remboursé en partie', RELEASED: 'Libéré',
  DISPUTED: 'En litige', DONE: 'Effectué', PAID: 'Versé', FROZEN: 'Gelé',
  // Identité
  NONE: 'Aucun dossier',
  // Incidents (contrat supposé)
  RECEIVED: 'Reçu', AWAITING_DETAILS: 'En attente de détails', INVESTIGATING: 'En investigation', WAITING_DETAILS: 'En attente de détails',
  // Remplacements (contrat supposé)
  OFFERED: 'Proposé', DECLINED: 'Refusé',
  // Notifications
  QUEUED: 'En file', SENT: 'Envoyée',
  // Gravité des incidents
  LOW: 'Gravité faible', MEDIUM: 'Gravité moyenne', CRITICAL: 'Gravité critique',
};

export const TRIP_STATUS_OPTIONS: [string, string][] = [
  ['DRAFT', 'Brouillons'], ['SCHEDULED', 'Actifs'], ['IN_PROGRESS', 'En cours'], ['COMPLETED', 'Terminés'], ['CANCELLED', 'Annulés'], ['ARCHIVED', 'Archivés'],
];

export const LEDGER_LABELS: Record<string, string> = {
  PAYMENT: 'Paiement', COMMISSION: 'Commission', REFUND: 'Remboursement', PENALTY: "Pénalité d'annulation", PAYOUT: 'Reversement',
};

export const SEVERITY_LABELS: Record<string, string> = { LOW: 'Faible', MEDIUM: 'Moyenne', CRITICAL: 'Critique' };

export const INCIDENT_CATEGORY_LABELS: Record<string, string> = {
  BEHAVIOUR: 'Comportement inapproprié', FRAUD: 'Fraude présumée', SAFETY: 'Sécurité', PAYMENT: 'Paiement',
  BOOKING_DISPUTE: 'Désaccord sur réservation', VEHICLE: 'Véhicule en mauvais état', GPS: 'Localisation défaillante', OTHER: 'Autre',
};

export const CHANNEL_LABELS: Record<string, string> = { IN_APP: 'Dans l’application', PUSH: 'Notification push', SMS: 'SMS', EMAIL: 'E-mail' };

/** Nombre issu d'une file plafonnée par l'API : au plafond, le vrai total est inconnu (« 100+ »). */
export function countLabel(count: number, cap: number): string {
  return count >= cap ? `${cap}+` : String(count);
}

export const REASON_LABELS: Record<string, string> = {
  SAFETY: 'Sécurité', HARASSMENT: 'Harcèlement', DANGEROUS_DRIVING: 'Conduite dangereuse', FRAUD: 'Fraude',
  NO_SHOW: 'Absence', OVERCHARGING: 'Participation excessive', OTHER: 'Autre',
};

export const FLAG_LABELS: Record<string, string> = {
  HIGH_PASSENGER_VOLUME: 'Volume de passagers élevé',
  HIGH_TRIP_VOLUME: 'Trop de trajets publiés',
  HIGH_DRIVER_CANCELLATION: 'Annulations fréquentes',
  MULTIPLE_REPORTS: 'Signalé par plusieurs personnes',
};

export const DOCUMENT_LABELS: Record<string, string> = {
  ID_CARD: "Pièce d'identité", DRIVING_LICENSE: 'Permis de conduire', VEHICLE_REGISTRATION: 'Carte grise', INSURANCE: 'Assurance', TECHNICAL_INSPECTION: 'Contrôle technique', OTHER: 'Autre',
};

export const label = (map: Record<string, string>, key: string | null | undefined) => (key ? (map[key] ?? key) : '—');

/** Nom affichable d'une personne : jamais d'identifiant brut ni de numéro à la place du prénom. */
export function displayName(u: { firstName?: string | null; lastName?: string | null } | null | undefined): string {
  const name = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
  return name || 'Sans nom';
}
