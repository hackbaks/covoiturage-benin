/**
 * Remplacements, notifications et sécurité : contrats NON VÉRIFIÉS (API en cours d'écriture au moment du développement).
 * Les normalisateurs ci-dessous acceptent plusieurs formes plausibles et n'échouent jamais sur un champ manquant.
 */
import { formatXof } from './format';
import { asItems } from './incidents';
import { summaryCount, payoutCount, payoutTotal, type FinanceSummary } from './finance';

// ------------------------------------------------------------ remplacements

export interface Replacement {
  id: string;
  createdAt: string;
  /** DRIVER_CANCELLED, UNAVAILABLE, NO_SHOW. */
  cause?: string | null;
  /** SEARCHING, OFFERED, TRANSFERRED, REFUNDED, EXPIRED… */
  status: string;
  route?: string | null;
  departureAt?: string | null;
  passenger?: { id?: string; firstName?: string | null; lastName?: string | null } | null;
  offers?: { id: string; status: string; route?: string | null }[];
  refundXof?: number | null;
  tripId?: string | null;
  bookingId?: string | null;
}

export const REPLACEMENT_CAUSE_LABELS: Record<string, string> = {
  DRIVER_CANCELLED: 'Annulation par le conducteur',
  UNAVAILABLE: 'Conducteur indisponible',
  NO_SHOW: 'Conducteur absent au départ',
  DRIVER_UNAVAILABLE: 'Conducteur indisponible',
  DRIVER_NO_SHOW: 'Conducteur absent au départ',
};

export const REPLACEMENT_STATUS_LABELS: Record<string, string> = {
  SEARCHING: 'Recherche en cours', OFFERED: 'Propositions envoyées', TRANSFERRED: 'Réservation transférée',
  REFUNDED: 'Remboursé automatiquement', EXPIRED: 'Sans réponse',
};

export interface ReplacementSummary {
  total: number;
  searching: number;
  offered: number;
  transferred: number;
  refunded: number;
  refundedXof: number;
}

export function summarizeReplacements(items: Replacement[]): ReplacementSummary {
  const count = (s: string) => items.filter((i) => i.status === s).length;
  return {
    total: items.length,
    searching: count('SEARCHING'),
    offered: count('OFFERED'),
    transferred: count('TRANSFERRED'),
    refunded: count('REFUNDED'),
    refundedXof: items.reduce((sum, i) => sum + (i.status === 'REFUNDED' && Number.isFinite(i.refundXof) ? (i.refundXof as number) : 0), 0),
  };
}

export const replacementItems = (data: unknown): Replacement[] => asItems<Replacement>(data);

// ------------------------------------------------------------- notifications

export interface ChannelStat {
  key: string;
  sent: number;
  failed: number;
  queued: number;
}

const n = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Accepte `{ EMAIL: 12 }` (envoyées) ou `{ EMAIL: { sent, failed, queued } }`, ou une liste `[{ key|channel|type, sent… }]`. */
export function normalizeStats(raw: unknown): ChannelStat[] {
  const row = (key: string, v: unknown): ChannelStat =>
    typeof v === 'number' ? { key, sent: v, failed: 0, queued: 0 } : { key, sent: n((v as Record<string, unknown>)?.sent), failed: n((v as Record<string, unknown>)?.failed), queued: n((v as Record<string, unknown>)?.queued) };
  if (Array.isArray(raw)) {
    return raw.map((r: Record<string, unknown>) => ({ ...row(String(r.key ?? r.channel ?? r.type ?? '?'), r) }));
  }
  if (raw && typeof raw === 'object') return Object.entries(raw).map(([k, v]) => row(k, v));
  return [];
}

export const failureRate = (s: ChannelStat): number | null => {
  const total = s.sent + s.failed;
  return total === 0 ? null : s.failed / total;
};

export interface NotificationStats {
  total?: number;
  byChannel?: unknown;
  byType?: unknown;
  defaults?: { type: string; channels?: string[]; enabled?: boolean }[];
}

export const NOTIFICATION_CHANNELS = ['IN_APP', 'PUSH', 'SMS', 'EMAIL'] as const;
export const NOTIFICATION_TITLE_MAX = 80;
export const NOTIFICATION_BODY_MAX = 500;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SendNotificationInput {
  userId: string;
  channel: string;
  title: string;
  body: string;
}

/** Contrôle d'un envoi ciblé avant appel : renvoie les messages d'erreur (liste vide si l'envoi est acceptable). */
export function validateSend(i: SendNotificationInput): string[] {
  const errors: string[] = [];
  if (!UUID.test(i.userId)) errors.push('Identifiant du destinataire invalide (UUID attendu).');
  if (!(NOTIFICATION_CHANNELS as readonly string[]).includes(i.channel)) errors.push('Canal inconnu.');
  if (!i.title.trim() || i.title.trim().length > NOTIFICATION_TITLE_MAX) errors.push(`Le titre est obligatoire (${NOTIFICATION_TITLE_MAX} caractères au plus).`);
  if (!i.body.trim() || i.body.trim().length > NOTIFICATION_BODY_MAX) errors.push(`Le message est obligatoire (${NOTIFICATION_BODY_MAX} caractères au plus).`);
  return errors;
}

// ----------------------------------------------------------------- sécurité

export interface SecurityCard {
  key: string;
  title: string;
  value: number;
  hint?: string;
  href?: string;
  alert?: boolean;
}

const SECURITY_LABELS: Record<string, [string, string | undefined]> = {
  failedPayments: ['Paiements en échec', '/finance/payments'],
  stalePendingPayments: ['Paiements restés « en cours »', '/finance/payments'],
  duplicatePaymentAttempts: ['Tentatives de double paiement bloquées', undefined],
  blockedPayouts: ['Reversements bloqués', '/finance/payouts'],
  frozenPayouts: ['Reversements gelés', '/finance/disputes'],
  failedPayouts: ['Reversements en échec', '/finance/payouts'],
  openDisputes: ['Litiges ouverts', '/finance/disputes'],
  failedRefunds: ['Remboursements en échec', '/finance/payments'],
};

/** Cartes d'indicateurs d'après la réponse de `/admin/security/summary` : seules les valeurs numériques sont retenues. */
export function securityCards(raw: unknown): SecurityCard[] {
  if (!raw || typeof raw !== 'object') return [];
  return Object.entries(raw as Record<string, unknown>)
    .filter(([, v]) => typeof v === 'number')
    .map(([key, v]) => {
      const [title, href] = SECURITY_LABELS[key] ?? [key, undefined];
      return { key, title, value: v as number, href, alert: (v as number) > 0 && key !== 'duplicatePaymentAttempts' };
    });
}

/** Repli quand le résumé de sécurité n'est pas disponible : indicateurs déduits du résumé financier. */
export function securityFromFinance(s: FinanceSummary): SecurityCard[] {
  const failed = summaryCount(s, 'FAILED');
  const disputed = summaryCount(s, 'DISPUTED');
  const frozen = payoutCount(s, 'FROZEN');
  const failedPayouts = payoutCount(s, 'FAILED');
  return [
    { key: 'failedPayments', title: 'Paiements en échec (30 jours)', value: failed, href: '/finance/payments', alert: failed > 0 },
    { key: 'openDisputes', title: 'Paiements en litige', value: disputed, href: '/finance/disputes', alert: disputed > 0 },
    { key: 'frozenPayouts', title: 'Reversements gelés', value: frozen, hint: formatXof(payoutTotal(s, 'FROZEN')), href: '/finance/disputes', alert: frozen > 0 },
    { key: 'failedPayouts', title: 'Reversements en échec', value: failedPayouts, href: '/finance/payouts', alert: failedPayouts > 0 },
  ];
}
