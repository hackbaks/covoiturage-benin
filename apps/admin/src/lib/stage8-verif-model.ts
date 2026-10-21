/**
 * Étape 8, vérification et suspension : logique pure (libellés, états, seuils, normalisation des réponses de l'API).
 * Aucun appel réseau ici, pour pouvoir tester sans API. Les routes sont dans `stage8-verif-endpoints.ts`.
 */
import { DOCUMENT_LABELS, formatXof } from './format';
import type { AdminRole } from './roles';

export type Tone = 'ok' | 'warn' | 'bad' | 'neutral';

// ------------------------------------------------------------------ pièces

/** Types de pièce de l'API ; les libellés partagés ne couvrent pas le passeport ni le contrôle technique. */
export const DOCUMENT_TYPES = ['ID_CARD', 'DRIVING_LICENSE', 'VEHICLE_REGISTRATION', 'INSURANCE', 'PASSPORT', 'TECHNICAL_INSPECTION', 'OTHER'] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

const EXTRA_DOCUMENT_LABELS: Record<string, string> = { PASSPORT: 'Passeport', TECHNICAL_INSPECTION: 'Contrôle technique' };

export function documentLabel(type: string | null | undefined): string {
  if (!type) return '—';
  return EXTRA_DOCUMENT_LABELS[type] ?? DOCUMENT_LABELS[type] ?? type;
}

/** Statut d'une pièce (VerificationStatus de l'API) : libellé et teinte. Un statut = une teinte ET un libellé. */
export const DOCUMENT_STATUS: Record<string, { label: string; tone: Tone }> = {
  SUBMITTED: { label: 'Reçue', tone: 'warn' },
  UNDER_REVIEW: { label: 'En cours d’examen', tone: 'warn' },
  VERIFIED: { label: 'Validée', tone: 'ok' },
  REJECTED: { label: 'Refusée', tone: 'bad' },
  TO_COMPLETE: { label: 'Complément demandé', tone: 'warn' },
};

export function documentStatus(status: string | null | undefined): { label: string; tone: Tone } {
  return (status && DOCUMENT_STATUS[status]) || { label: status ?? '—', tone: 'neutral' };
}

/** Décisions que la route `POST /admin/vehicles/:id/documents/:documentId/review` accepte (ReviewVehicleDocumentDto). */
export const REVIEW_DECISIONS = ['VERIFIED', 'REJECTED', 'TO_COMPLETE'] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

/** Le motif du DTO : 3 à 300 caractères, obligatoire pour un refus ou une demande de complément. */
export const DOCUMENT_NOTE_RULE = { min: 3, max: 300 } as const;

export const DECISION_LABELS: Record<ReviewDecision, string> = {
  VERIFIED: 'Valider',
  REJECTED: 'Refuser',
  TO_COMPLETE: 'Demander un complément',
};

/**
 * Décisions réellement utiles selon l'état courant : on ne propose pas de répéter la décision déjà prise.
 * (L'API accepte n'importe quel état de départ ; une décision identique serait sans effet.)
 */
export function availableDecisions(status: string | null | undefined): ReviewDecision[] {
  return REVIEW_DECISIONS.filter((d) => d !== status);
}

export function validateDecision(decision: string, note: string): string | null {
  if (!(REVIEW_DECISIONS as readonly string[]).includes(decision)) return 'Décision invalide.';
  const text = note.trim();
  if (decision === 'VERIFIED') return text.length > DOCUMENT_NOTE_RULE.max ? `Le motif ne peut pas dépasser ${DOCUMENT_NOTE_RULE.max} caractères.` : null;
  if (!text) return 'Un motif est obligatoire pour un refus ou une demande de complément.';
  if (text.length < DOCUMENT_NOTE_RULE.min) return `Le motif doit contenir au moins ${DOCUMENT_NOTE_RULE.min} caractères.`;
  if (text.length > DOCUMENT_NOTE_RULE.max) return `Le motif ne peut pas dépasser ${DOCUMENT_NOTE_RULE.max} caractères.`;
  return null;
}

// ------------------------------------------------------------------ dates d'expiration

export const EXPIRY_WARNING_DAYS = 30;
const DAY_MS = 86_400_000;

export type ExpiryState = { kind: 'none' } | { kind: 'expired'; days: number } | { kind: 'soon'; days: number } | { kind: 'ok'; days: number };

/** Jours entiers restants avant l'expiration (négatif = déjà expirée). */
export function daysUntil(iso: string | null | undefined, now: Date = new Date()): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return Math.ceil((t - now.getTime()) / DAY_MS);
}

export function expiryState(iso: string | null | undefined, now: Date = new Date()): ExpiryState {
  const days = daysUntil(iso, now);
  if (days === null) return { kind: 'none' };
  if (days <= 0) return { kind: 'expired', days: Math.abs(days) };
  if (days < EXPIRY_WARNING_DAYS) return { kind: 'soon', days };
  return { kind: 'ok', days };
}

/** Texte et teinte de l'avertissement d'expiration (jamais la couleur seule). `null` = rien à signaler. */
export function expiryBadge(iso: string | null | undefined, now: Date = new Date()): { label: string; tone: Tone } | null {
  const s = expiryState(iso, now);
  if (s.kind === 'expired') return { label: 'Expirée', tone: 'bad' };
  if (s.kind === 'soon') return { label: s.days === 1 ? 'Expire dans 1 jour' : `Expire dans ${s.days} jours`, tone: 'warn' };
  return null;
}

const DAY_FORMAT = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Porto-Novo', year: 'numeric', month: '2-digit', day: '2-digit' });

/** Jour (AAAA-MM-JJ, heure du Bénin) d'une date ISO : valeur d'un champ `<input type="date">`. */
export function toDayInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : DAY_FORMAT.format(d);
}

/**
 * Date saisie (jour) -> instant envoyé à l'API : fin de journée au Bénin, pour qu'une pièce valable « jusqu'au 31 »
 * ne soit pas comptée expirée dès le matin du 31. `null` si la saisie est vide ou illisible.
 */
export function dayToExpiryIso(day: string | null | undefined): string | null {
  const v = (day ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T23:59:59+01:00`);
  if (Number.isNaN(d.getTime()) || toDayInput(d.toISOString()) !== v) return null;
  return d.toISOString();
}

/** Ancienneté d'une pièce reçue : « il y a 3 j » / « il y a 5 h », et dépassement du seuil de 48 h. */
export const WAITING_WARNING_HOURS = 48;

export function waitingHours(createdAt: string | null | undefined, now: Date = new Date()): number {
  const t = Date.parse(createdAt ?? '');
  return Number.isNaN(t) ? 0 : Math.max(Math.floor((now.getTime() - t) / 3_600_000), 0);
}

export function waitingLabel(createdAt: string | null | undefined, now: Date = new Date()): string {
  const h = waitingHours(createdAt, now);
  if (h < 1) return 'il y a moins d’1 h';
  if (h < 48) return `il y a ${h} h`;
  return `il y a ${Math.floor(h / 24)} j`;
}

export const isLate = (createdAt: string | null | undefined, now: Date = new Date()) => waitingHours(createdAt, now) >= WAITING_WARNING_HOURS;

// ------------------------------------------------------------------ file des pièces (A11)

export interface PendingDocument {
  id: string;
  type: string;
  vehicleId: string | null;
  plate: string | null;
  driverId: string;
  driverName: string;
  countryId: string | null;
  createdAt: string;
  expiresAt: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
}

/** Réponse paginée tolérante : `{ items, total }` (contrat) ou simple tableau. */
export function asPage<T>(raw: unknown): Page<T> {
  if (Array.isArray(raw)) return { items: raw as T[], total: raw.length };
  if (raw && typeof raw === 'object' && Array.isArray((raw as { items?: unknown }).items)) {
    const o = raw as { items: T[]; total?: unknown };
    return { items: o.items, total: typeof o.total === 'number' ? o.total : o.items.length };
  }
  return { items: [], total: 0 };
}

export const PENDING_AGE_FILTERS = [
  { key: '', label: 'Toute ancienneté' },
  { key: 'late', label: `Plus de ${WAITING_WARNING_HOURS} h` },
] as const;

export const EXPIRY_FILTERS = [
  { key: '', label: 'Toute expiration' },
  { key: 'soon', label: `Expirant sous ${EXPIRY_WARNING_DAYS} jours` },
] as const;

/** Filtres sans équivalent dans l'API (ancienneté, expiration) : appliqués à la page chargée. */
export function filterPending(items: PendingDocument[], opts: { age?: string; expiry?: string }, now: Date = new Date()): PendingDocument[] {
  return items.filter((d) => {
    if (opts.age === 'late' && !isLate(d.createdAt, now)) return false;
    if (opts.expiry === 'soon') {
      const s = expiryState(d.expiresAt, now);
      if (s.kind !== 'soon' && s.kind !== 'expired') return false;
    }
    return true;
  });
}

/** Destination de l'action « Examiner » : pièce de véhicule -> A10 ; pièce personnelle -> dossier du conducteur. */
export function reviewHref(d: Pick<PendingDocument, 'id' | 'vehicleId' | 'driverId'>): string {
  return d.vehicleId ? `/vehicles/${d.vehicleId}/documents/${d.id}` : `/drivers/${d.driverId}`;
}

// ------------------------------------------------------------------ véhicules bloqués (A12)

export type BlockState = 'MISSING' | 'EXPIRED' | 'REJECTED' | 'PENDING';

export const BLOCK_STATES: Record<BlockState, { label: string; tone: Tone }> = {
  MISSING: { label: 'manquante', tone: 'bad' },
  EXPIRED: { label: 'expirée', tone: 'bad' },
  REJECTED: { label: 'refusée', tone: 'bad' },
  PENDING: { label: 'en attente d’examen', tone: 'warn' },
};

export interface BlockedVehicle {
  driverId: string;
  driverName: string;
  driverPhone: string | null;
  vehicleId: string;
  plate: string;
  reasons: { type: string; state: BlockState | string }[];
  since: string | null;
}

export function blockReason(r: { type: string; state: string }): { text: string; tone: Tone } {
  const s = BLOCK_STATES[r.state as BlockState];
  return { text: `${documentLabel(r.type)} ${s?.label ?? r.state.toLowerCase()}`, tone: s?.tone ?? 'neutral' };
}

// ------------------------------------------------------------------ statut du dossier conducteur (A15, A16)

export const DRIVER_STATUSES = ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED', 'EXPIRED'] as const;
export type DriverStatus = (typeof DRIVER_STATUSES)[number];

export const DRIVER_STATUS: Record<DriverStatus, { label: string; tone: Tone }> = {
  DRAFT: { label: 'Brouillon', tone: 'neutral' },
  PENDING_REVIEW: { label: 'En examen', tone: 'warn' },
  APPROVED: { label: 'Approuvé', tone: 'ok' },
  REJECTED: { label: 'Refusé', tone: 'bad' },
  SUSPENDED: { label: 'Suspendu', tone: 'bad' },
  EXPIRED: { label: 'Expiré', tone: 'warn' },
};

export function driverStatus(status: string | null | undefined): { label: string; tone: Tone } {
  return (status && DRIVER_STATUS[status as DriverStatus]) || { label: status ?? '—', tone: 'neutral' };
}

/**
 * Statut du cahier quand l'API ne le renvoie pas (ancienne réponse) : même règle que `driverStatusOf` côté API,
 * hors le cas « brouillon » qui demande le nombre de pièces.
 */
export function deriveDriverStatus(d: { status?: string; verificationStatus?: string; suspended?: boolean; suspendedFor?: string | null }): DriverStatus {
  if (d.status && (DRIVER_STATUSES as readonly string[]).includes(d.status)) return d.status as DriverStatus;
  if (d.suspended) return d.suspendedFor === 'DOCUMENT_EXPIRED' ? 'EXPIRED' : 'SUSPENDED';
  if (d.verificationStatus === 'VERIFIED') return 'APPROVED';
  if (d.verificationStatus === 'REJECTED') return 'REJECTED';
  return 'PENDING_REVIEW';
}

export const SUSPENSION_CAUSES: Record<string, string> = {
  ADMIN: 'Suspension décidée par l’administration',
  DOCUMENT_EXPIRED: 'Pièce expirée (suspension automatique)',
};

export function suspensionCauseLabel(cause: string | null | undefined): string | null {
  if (!cause) return null;
  return SUSPENSION_CAUSES[cause] ?? cause;
}

// ------------------------------------------------------------------ bilan d'une suspension (A14)

export interface SuspensionBilan {
  cancelled: number;
  notified: number;
  searching: number;
  /** Trajets dont l'annulation a échoué : à reprendre à la main. */
  failed: number;
  /** Passagers remboursés sur le moment (les remboursements après recherche de remplacement viennent ensuite). */
  refundedPassengers: number;
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.trunc(v) : null);
const count = (v: unknown): number => (Array.isArray(v) ? v.length : (num(v) ?? 0));

/**
 * Lit la réponse de `POST /admin/drivers/:id/suspension` : bilan à la racine (`cancelled`, `notified`, `searching`,
 * `failed[]`, `refundedPassengers`), avec repli sur les champs historiques (`cancelledTrips`, `notifiedBookings`, `failedTrips[]`). Retourne `null` si rien n'a été annulé ni signalé.
 */
export function normalizeSuspensionBilan(raw: unknown): SuspensionBilan | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const cancelled = num(r.cancelled) ?? num(r.cancelledTrips);
  if (cancelled === null && r.failed === undefined && r.failedTrips === undefined) return null;
  return {
    cancelled: cancelled ?? 0,
    notified: num(r.notified) ?? num(r.notifiedBookings) ?? 0,
    searching: num(r.searching) ?? 0,
    failed: count(r.failed ?? r.failedTrips),
    refundedPassengers: num(r.refundedPassengers) ?? 0,
  };
}

/** Le bilan voyage dans l'adresse de la page (de simples compteurs, aucune donnée personnelle). */
export function bilanToQuery(b: SuspensionBilan): Record<string, string> {
  return {
    bilan: '1',
    bc: String(b.cancelled), bn: String(b.notified), bs: String(b.searching), bf: String(b.failed),
    br: String(b.refundedPassengers),
  };
}

export function bilanFromQuery(sp: Record<string, string | string[] | undefined>): SuspensionBilan | null {
  const one = (k: string) => (Array.isArray(sp[k]) ? (sp[k] as string[])[0] : (sp[k] as string | undefined));
  if (one('bilan') !== '1') return null;
  const n = (k: string): number | null => {
    const v = Number(one(k));
    return one(k) !== undefined && Number.isFinite(v) && v >= 0 && v < 100_000 ? Math.trunc(v) : null;
  };
  return { cancelled: n('bc') ?? 0, notified: n('bn') ?? 0, searching: n('bs') ?? 0, failed: n('bf') ?? 0, refundedPassengers: n('br') ?? 0 };
}

// ------------------------------------------------------------------ trajets annulés par suspension (A13)

export interface SuspensionCancelledTrip {
  tripId: string;
  cancelledAt: string | null;
  cause: string | null;
  driverId: string;
  driverName: string;
  originLabel: string;
  destinationLabel: string;
  departureAt: string;
  bookings: number;
  replacement: { transferred: number; refunded: number; searching: number; failed: number };
}

export const CANCEL_CAUSES: Record<string, string> = {
  DRIVER: 'Annulé par le conducteur',
  DRIVER_SUSPENDED: 'Conducteur suspendu',
  DOCUMENT_EXPIRED: 'Pièce expirée',
  ADMIN: 'Annulé par l’administration',
};

export const cancelCauseLabel = (c: string | null | undefined) => (c ? (CANCEL_CAUSES[c] ?? c) : '—');

export const OUTCOME_FILTERS = [
  { key: '', label: 'Tous' },
  { key: 'failed', label: 'Échecs à reprendre' },
] as const;

/** Badges de remplacement d'un trajet : un libellé et une teinte par issue présente. */
export function replacementBadges(r: SuspensionCancelledTrip['replacement']): { label: string; tone: Tone }[] {
  const out: { label: string; tone: Tone }[] = [];
  if (r.failed > 0) out.push({ label: `Échec à reprendre (${r.failed})`, tone: 'bad' });
  if (r.searching > 0) out.push({ label: `En recherche (${r.searching})`, tone: 'warn' });
  if (r.transferred > 0) out.push({ label: `Trouvé (${r.transferred})`, tone: 'ok' });
  if (r.refunded > 0) out.push({ label: `Remboursé (${r.refunded})`, tone: 'neutral' });
  return out;
}

export const hasFailure = (t: SuspensionCancelledTrip) => t.replacement.failed > 0;

export interface SuspensionTotals {
  trips: number;
  bookings: number;
  transferred: number;
  refunded: number;
  searching: number;
  failed: number;
}

export function totalsOf(items: SuspensionCancelledTrip[]): SuspensionTotals {
  return items.reduce<SuspensionTotals>(
    (a, t) => ({
      trips: a.trips + 1,
      bookings: a.bookings + t.bookings,
      transferred: a.transferred + t.replacement.transferred,
      refunded: a.refunded + t.replacement.refunded,
      searching: a.searching + t.replacement.searching,
      failed: a.failed + t.replacement.failed,
    }),
    { trips: 0, bookings: 0, transferred: 0, refunded: 0, searching: 0, failed: 0 },
  );
}

// ------------------------------------------------------------------ tableau de bord (A22)

export interface VerificationDashboard {
  pendingDocuments: number;
  blockedDrivers: number;
  blockedVehicles: number;
  documentsExpiringIn30Days: number;
}

export interface VerifTile {
  key: string;
  title: string;
  value: string;
  hint?: string;
  href: string;
  alert: boolean;
}

export function asVerificationDashboard(raw: unknown): VerificationDashboard | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const keys = ['pendingDocuments', 'blockedDrivers', 'blockedVehicles', 'documentsExpiringIn30Days'] as const;
  if (!keys.every((k) => typeof r[k] === 'number')) return null;
  return Object.fromEntries(keys.map((k) => [k, r[k]])) as unknown as VerificationDashboard;
}

/**
 * Les trois tuiles du tableau de bord. « Pièces expirant sous 30 jours » mène à la file des pièces filtrée
 * sur l'expiration (filtre appliqué à la page chargée : l'API n'a pas de liste dédiée).
 */
export function buildVerificationTiles(d: VerificationDashboard | null): VerifTile[] {
  if (!d) return [];
  return [
    { key: 'v-pending', title: 'Pièces à examiner', value: String(d.pendingDocuments), href: '/documents/pending', alert: d.pendingDocuments > 0 },
    { key: 'v-blocked', title: 'Conducteurs bloqués', value: String(d.blockedDrivers), hint: d.blockedVehicles ? `${d.blockedVehicles} véhicule${d.blockedVehicles > 1 ? 's' : ''}` : undefined, href: '/vehicles/blocked', alert: d.blockedDrivers > 0 },
    { key: 'v-expiring', title: 'Pièces expirant sous 30 jours', value: String(d.documentsExpiringIn30Days), href: '/documents/pending?expiry=soon', alert: false },
  ];
}

/** Rôles autorisés par le contrat M7 (menu et pages). */
export const VERIF_QUEUE_ROLES: AdminRole[] = ['VERIFICATION', 'SUPPORT'];
export const SUSPENSION_CANCELLED_ROLES: AdminRole[] = ['MODERATION', 'SUPPORT'];
/** Rôles autorisés à reprendre les remboursements en échec (API : MODERATION, FINANCE ; SUPER_ADMIN toujours). */
export const REFUND_RETRY_ROLES: AdminRole[] = ['MODERATION', 'FINANCE'];
/** Rôles autorisés à décider d'une pièce de véhicule (AdminVehiclesController : VERIFICATION). */
export const DOCUMENT_REVIEW_ROLES: AdminRole[] = ['VERIFICATION'];
/** Rôles autorisés à ouvrir un dossier conducteur (AdminDriversController). */
export const DRIVER_FILE_ROLES: AdminRole[] = ['VERIFICATION', 'MODERATION'];

// ------------------------------------------------------------------ trajets (A20)

export const BOOKING_MODES: Record<string, string> = { AUTOMATIC: 'Immédiate', MANUAL: 'Sur demande' };
export const bookingModeLabel = (m: string | null | undefined) => (m ? (BOOKING_MODES[m] ?? m) : '—');

/** Distance figée à la création du trajet (mètres -> km, une décimale). */
export function distanceKm(distanceM: number | null | undefined): string {
  if (typeof distanceM !== 'number' || !Number.isFinite(distanceM) || distanceM < 0) return '—';
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 }).format(distanceM / 1000)} km`;
}

/** Montant dans la devise du trajet ; sans devise connue ou en FCFA, format habituel du back-office. */
export function formatTripMoney(amount: number | null | undefined, currencyCode: string | null | undefined): string {
  if (amount === null || amount === undefined) return '—';
  if (!currencyCode || currencyCode === 'XOF') return formatXof(amount);
  try {
    return new Intl.NumberFormat('fr-FR', { style: 'currency', currency: currencyCode, maximumFractionDigits: 0 }).format(amount);
  } catch {
    return `${new Intl.NumberFormat('fr-FR').format(amount)} ${currencyCode}`;
  }
}

// ------------------------------------------------------------------ A13 : reprise des remboursements

export interface RefundRetryResult {
  requeued: number;
  alreadyDone: number;
}

/** Réponse de `POST /admin/trips/:id/refunds/retry`, ou `null` si elle n'a pas la forme du contrat. */
export function asRefundRetry(data: unknown): RefundRetryResult | null {
  const d = data as Partial<RefundRetryResult> | null;
  return d && Number.isInteger(d.requeued) && Number.isInteger(d.alreadyDone) ? { requeued: d.requeued!, alreadyDone: d.alreadyDone! } : null;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Conséquence rappelée avant la reprise : combien de passagers sont concernés, et ce que l'action ne fait pas. */
export function refundRetryConsequence(failed: number): string {
  return `${plural(failed, 'passager a', 'passagers ont')} un remboursement en échec sur ce trajet. Ces remboursements seront remis en file puis retentés tout de suite. Un remboursement déjà versé n’est jamais repris : personne n’est remboursé deux fois.`;
}

/** Message de résultat après la reprise. */
export function refundRetryMessage(r: RefundRetryResult): string {
  if (r.requeued === 0) return `Aucun remboursement à reprendre${r.alreadyDone > 0 ? ` (${plural(r.alreadyDone, 'déjà versé', 'déjà versés')})` : ''}.`;
  return `${plural(r.requeued, 'remboursement remis en file', 'remboursements remis en file')}.`;
}

export const LIST_PATH = '/trips/suspension-cancelled';

/** Retour à la liste d'origine (filtre et pagination), jamais ailleurs : une valeur étrangère est ignorée. */
export function safeBack(value: unknown): string {
  const v = typeof value === 'string' ? value : '';
  return v === LIST_PATH || v.startsWith(`${LIST_PATH}?`) ? v : LIST_PATH;
}
