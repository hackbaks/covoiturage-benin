import type { FrozenCancellationPolicy, FrozenCancellationTier } from '../api/stage8-passenger-b';
import type { CancellationPolicy, CancellationTier } from '../api/types';
import { formatDateTime } from '../lib/datetime';
import { describeCancellationPolicy } from '../lib/money';

export interface TierRow {
  key: string;
  label: string;
  /** Période du palier, calculée depuis l'heure de départ (« Jusqu’au … », « Du … au … »). */
  window: string;
  penaltyPct: number;
  /** Montant remboursé dans ce palier, si un montant payé est connu. */
  refundXof: number | null;
  active: boolean;
}

const sortDesc = (tiers: CancellationTier[]) => [...tiers].sort((a, b) => b.minHours - a.minHours);

/** Palier applicable : même règle que `refundOnCancel` (premier palier dont le seuil est atteint, sinon le dernier). */
export function activeTierIndex(policy: CancellationPolicy, hoursBefore: number): number {
  const tiers = sortDesc(policy.tiers);
  if (!tiers.length) return -1;
  const i = tiers.findIndex((t) => hoursBefore >= t.minHours);
  return i === -1 ? tiers.length - 1 : i;
}

const at = (departureAt: string, hours: number) => formatDateTime(new Date(new Date(departureAt).getTime() - hours * 3_600_000));

export function buildTierRows(policy: CancellationPolicy, opts: { departureAt: string; hoursBefore: number; paidXof: number | null }): TierRow[] {
  const tiers = sortDesc(policy.tiers);
  const labels = describeCancellationPolicy(policy);
  const active = activeTierIndex(policy, opts.hoursBefore);
  return tiers.map((t, i) => {
    const upper = i > 0 ? tiers[i - 1]!.minHours : null;
    const end = t.minHours > 0 ? at(opts.departureAt, t.minHours) : formatDateTime(opts.departureAt);
    const window = upper === null ? `Jusqu’au ${end}` : `Du ${at(opts.departureAt, upper)} au ${end}`;
    const refundXof = opts.paidXof !== null && opts.paidXof > 0 ? opts.paidXof - Math.floor((opts.paidXof * t.penaltyPct) / 100) : null;
    return { key: `${t.minHours}`, label: labels[i] ?? '', window, penaltyPct: t.penaltyPct, refundXof, active: i === active };
  });
}

// ---- Règles FIGÉES de la réservation (GET /reservations/:id → cancellationPolicy)

export interface FrozenTierRow {
  key: string;
  label: string;
  /** « Plus de 24 h avant le départ », « Entre 2 h et 24 h avant le départ », « Moins de 2 h avant le départ ». */
  window: string;
  refundPercent: number;
  /** Montant remboursé dans ce palier, si le montant payé est connu. */
  refundXof: number | null;
  active: boolean;
}

/** Le serveur fournit-il des paliers exploitables ? Sinon l'écran retombe sur le barème en vigueur, étiqueté comme tel. */
export function hasFrozenPolicy(p: FrozenCancellationPolicy | null | undefined): p is FrozenCancellationPolicy {
  return !!p && Array.isArray(p.tiers) && p.tiers.length > 0 && typeof p.hoursBeforeDeparture === 'number';
}

const sortFrozen = (tiers: FrozenCancellationTier[]) => [...tiers].sort((a, b) => b.minHours - a.minHours);
const hoursText = (h: number) => `${String(h).replace('.', ',')} h`;

/** Palier applicable : le plus long dont le seuil est atteint ; après le départ (heures négatives), le dernier palier. */
export function activeFrozenTierIndex(p: FrozenCancellationPolicy): number {
  const tiers = sortFrozen(p.tiers);
  if (!tiers.length) return -1;
  const i = tiers.findIndex((t) => p.hoursBeforeDeparture >= t.minHours && (t.maxHours === null || p.hoursBeforeDeparture < t.maxHours));
  return i === -1 ? tiers.length - 1 : i;
}

export function frozenTierWindow(t: FrozenCancellationTier): string {
  if (t.maxHours === null) return `${hoursText(t.minHours)} ou plus avant le départ`;
  if (t.minHours === 0) return `Moins de ${hoursText(t.maxHours)} avant le départ`;
  return `Entre ${hoursText(t.minHours)} et ${hoursText(t.maxHours)} avant le départ`;
}

export const frozenTierLabel = (refundPercent: number): string => (refundPercent >= 100 ? 'Remboursement intégral' : refundPercent <= 0 ? 'Aucun remboursement' : `${refundPercent} % remboursés`);

/** Même arrondi que le serveur : pénalité = partie entière de (payé × pénalité %), remboursé = payé − pénalité. */
export function refundForPercent(paidXof: number, refundPercent: number): number {
  const penaltyPct = 100 - Math.min(100, Math.max(0, refundPercent));
  return paidXof - Math.floor((paidXof * penaltyPct) / 100);
}

/** `highlight` : n'indique le palier actuel que si une pénalité peut s'appliquer (réservation acceptée). */
export function buildFrozenTierRows(p: FrozenCancellationPolicy, opts: { paidXof: number | null; highlight: boolean }): FrozenTierRow[] {
  const active = opts.highlight ? activeFrozenTierIndex(p) : -1;
  return sortFrozen(p.tiers).map((t, i) => ({
    key: `${t.minHours}`,
    label: frozenTierLabel(t.refundPercent),
    window: frozenTierWindow(t),
    refundPercent: t.refundPercent,
    refundXof: opts.paidXof !== null && opts.paidXof > 0 ? refundForPercent(opts.paidXof, t.refundPercent) : null,
    active: i === active,
  }));
}
