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
