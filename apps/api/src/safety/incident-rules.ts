import { AdminRoleType, ReportStatus } from '@prisma/client';

/** Catégories d'incident (spécification 13.1), stockées dans `Report.reason`. */
export const INCIDENT_CATEGORIES = ['BEHAVIOR', 'FRAUD', 'SAFETY', 'PAYMENT', 'BOOKING_DISPUTE', 'VEHICLE_CONDITION', 'GPS', 'OTHER'] as const;
export type IncidentCategory = (typeof INCIDENT_CATEGORIES)[number];

export const INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'CRITICAL'] as const;

/** Catégories qui engagent de l'argent : le paiement lié est gelé jusqu'à la décision. */
export const FINANCIAL_CATEGORIES: readonly string[] = ['PAYMENT', 'BOOKING_DISPUTE'];

/** Anciens motifs de signalement (`POST /reports`) rattachés à leur catégorie d'incident. */
const LEGACY_REASONS: Record<string, IncidentCategory> = {
  SAFETY: 'SAFETY',
  HARASSMENT: 'BEHAVIOR',
  DANGEROUS_DRIVING: 'SAFETY',
  FRAUD: 'FRAUD',
  NO_SHOW: 'BOOKING_DISPUTE',
  OVERCHARGING: 'PAYMENT',
  OTHER: 'OTHER',
};

export function categoryOf(reason: string): string {
  return (INCIDENT_CATEGORIES as readonly string[]).includes(reason) ? reason : (LEGACY_REASONS[reason] ?? 'OTHER');
}

/** Étapes : Reçu (OPEN), En attente de détails, En investigation, Résolu. Pas de retour à OPEN, ni de sortie d'un état final. */
const TRANSITIONS: Record<ReportStatus, ReportStatus[]> = {
  OPEN: ['WAITING_DETAILS', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'],
  WAITING_DETAILS: ['IN_REVIEW', 'RESOLVED', 'DISMISSED'],
  IN_REVIEW: ['WAITING_DETAILS', 'RESOLVED', 'DISMISSED'],
  RESOLVED: [],
  DISMISSED: [],
};

export function canMoveIncident(from: ReportStatus, to: ReportStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

export const isClosed = (status: ReportStatus) => status === 'RESOLVED' || status === 'DISMISSED';

/** Rôles qui traitent les incidents. VERIFICATION n'en fait pas partie ; FINANCE ne voit que les dossiers d'argent. */
const HANDLERS: readonly AdminRoleType[] = ['SUPER_ADMIN', 'SUPPORT', 'MODERATION', 'FINANCE'];

/** Le rôle traite-t-il les incidents ? (VERIFICATION et les rôles hors de la liste n'y ont aucun accès.) */
export const isHandler = (role: AdminRoleType | null): role is AdminRoleType => !!role && HANDLERS.includes(role);

export function canHandle(role: AdminRoleType | null, incident: { reason: string; paymentId: string | null }): boolean {
  if (!role || !HANDLERS.includes(role)) return false;
  if (role !== 'FINANCE') return true;
  return FINANCIAL_CATEGORIES.includes(categoryOf(incident.reason)) || !!incident.paymentId;
}

/**
 * Le gel automatique des fonds n'est permis que pour un trajet commencé ou terminé et une réservation acceptée :
 * avant, les fonds sont déjà en séquestre et rien ne presse ; sinon, un simple signalement suffirait à bloquer un paiement.
 */
export function freezeAllowedByState(tripStatus: string, bookingStatus: string): boolean {
  return bookingStatus === 'ACCEPTED' && (tripStatus === 'IN_PROGRESS' || tripStatus === 'COMPLETED');
}

/** Remboursement, dégel et libération : réservés à la finance et au super-administrateur. */
export const canMoveMoney = (role: AdminRoleType | null) => role === 'FINANCE' || role === 'SUPER_ADMIN';
/** Suspension d'un conducteur : modération et super-administrateur (comme `/admin/users/:id/suspension`). */
export const canSuspend = (role: AdminRoleType | null) => role === 'MODERATION' || role === 'SUPER_ADMIN';

export const INCIDENT_UPLOAD_TYPES = ['image/jpeg', 'image/png', 'application/pdf'] as const;
export const INCIDENT_EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };
export const MAX_ATTACHMENTS = 5;

export const incidentKeyPrefix = (userId: string) => `incidents/${userId}/`;

/** Une pièce jointe doit venir de l'espace de dépôt de l'auteur (clé produite par `upload-url`). */
export function isOwnAttachment(userId: string, key: string): boolean {
  return key.startsWith(incidentKeyPrefix(userId)) && !key.includes('..') && /^[A-Za-z0-9/_.-]+$/.test(key);
}

/** Vocabulaire historique du back-office, accepté en entrée et converti vers les statuts enregistrés. */
const STATUS_ALIASES: Record<string, ReportStatus> = {
  RECEIVED: 'OPEN',
  AWAITING_DETAILS: 'WAITING_DETAILS',
  INVESTIGATING: 'IN_REVIEW',
};

export const INCIDENT_STATUS_INPUTS = ['OPEN', 'WAITING_DETAILS', 'IN_REVIEW', 'RESOLVED', 'DISMISSED', ...Object.keys(STATUS_ALIASES)] as const;

export function normalizeStatus(status: string | undefined): ReportStatus | undefined {
  if (!status) return undefined;
  return STATUS_ALIASES[status] ?? (status as ReportStatus);
}

/** Mesures du formulaire de résolution du back-office, converties vers l'issue financière et la suspension. */
export function outcomeOfAction(action: string | undefined): { outcome: 'REFUND_FULL' | 'NO_FINANCIAL_ACTION'; suspendTarget: boolean; escalate: boolean } {
  return {
    outcome: action === 'REFUND' ? 'REFUND_FULL' : 'NO_FINANCIAL_ACTION',
    suspendTarget: action === 'SUSPENSION',
    escalate: action === 'ESCALATION',
  };
}
