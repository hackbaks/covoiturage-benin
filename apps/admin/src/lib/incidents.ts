/**
 * Incidents (spécification 13 de FEATURES.md). Contrat aligné sur apps/api/src/safety : l'API enregistre OPEN, WAITING_DETAILS,
 * IN_REVIEW, RESOLVED et DISMISSED ; elle accepte encore en entrée les anciens noms RECEIVED, AWAITING_DETAILS et INVESTIGATING.
 * Les types restent tolérants et `asItems` accepte une liste nue ou une page `{ items }`.
 */
export const INCIDENT_STATUSES = ['OPEN', 'WAITING_DETAILS', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] as const;
export const INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'CRITICAL'] as const;
export const INCIDENT_ACTIONS = ['NONE', 'REFUND', 'SUSPENSION', 'MODERATION', 'ESCALATION'] as const;
export type IncidentAction = (typeof INCIDENT_ACTIONS)[number];

export const INCIDENT_ACTION_LABELS: Record<IncidentAction, string> = {
  NONE: 'Aucune mesure',
  REFUND: 'Remboursement (partiel ou complet)',
  SUSPENSION: 'Suspension temporaire du compte',
  MODERATION: 'Modération de contenu',
  ESCALATION: 'Escalade vers les autorités',
};

export interface IncidentMessage {
  id: string;
  body: string;
  createdAt: string;
  authorId?: string | null;
  /** Message de l'équipe (visible de la personne) ou note interne. */
  fromStaff?: boolean;
  internal?: boolean;
}

export interface Incident {
  id: string;
  category: string;
  severity: string;
  status: string;
  description?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  reporterId?: string | null;
  reporter?: { id?: string; firstName?: string | null; lastName?: string | null } | null;
  targetId?: string | null;
  tripId?: string | null;
  bookingId?: string | null;
  paymentId?: string | null;
  resolution?: string | null;
  messages?: IncidentMessage[];
}

export function asItems<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  const items = (data as { items?: unknown } | null)?.items;
  return Array.isArray(items) ? (items as T[]) : [];
}

const SEVERITY_RANK: Record<string, number> = { CRITICAL: 0, MEDIUM: 1, LOW: 2 };

/** Les incidents critiques d'abord, puis les plus anciens (ceux qui attendent depuis le plus longtemps). */
export function sortIncidents(items: Incident[]): Incident[] {
  return [...items].sort((a, b) => (SEVERITY_RANK[a.severity] ?? 3) - (SEVERITY_RANK[b.severity] ?? 3) || a.createdAt.localeCompare(b.createdAt));
}

export const isOpenIncident = (i: Pick<Incident, 'status'>): boolean => i.status !== 'RESOLVED' && i.status !== 'DISMISSED';

/** Dossier encore « Reçu » (non pris en charge) : nouveau nom de l'API ou ancien nom. */
export const isReceivedIncident = (i: Pick<Incident, 'status'>): boolean => i.status === 'OPEN' || i.status === 'RECEIVED';

/** Compte des incidents par statut, pour l'en-tête de la page. */
export function countByStatus(items: Incident[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) out[i.status] = (out[i.status] ?? 0) + 1;
  return out;
}

export function isIncidentAction(v: string): v is IncidentAction {
  return (INCIDENT_ACTIONS as readonly string[]).includes(v);
}
