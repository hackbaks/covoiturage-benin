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
};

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
  ID_CARD: "Pièce d'identité", DRIVING_LICENSE: 'Permis de conduire', VEHICLE_REGISTRATION: 'Carte grise', INSURANCE: 'Assurance', OTHER: 'Autre',
};

export const label = (map: Record<string, string>, key: string | null | undefined) => (key ? (map[key] ?? key) : '—');

/** Nom affichable d'une personne : jamais d'identifiant brut ni de numéro à la place du prénom. */
export function displayName(u: { firstName?: string | null; lastName?: string | null } | null | undefined): string {
  const name = [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim();
  return name || 'Sans nom';
}
