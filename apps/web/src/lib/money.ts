/*
 * Copie de apps/mobile/src/lib/money.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
import type { CancellationPolicy, CancellationTier, CommissionPolicy } from './api-types';
import { formatXof } from './format';

/** Montants d'une réservation pour un prix par place, comme le calcule l'API (FCFA entiers, jamais de fraction). */
export interface Amounts {
  subtotalXof: number;
  commissionXof: number;
  passengerPaysXof: number;
  driverNetXof: number;
}

/** Commission par défaut tant que `GET /commissions/config` n'a pas répondu (même valeur de départ que l'API). */
export const DEFAULT_COMMISSION: CommissionPolicy = { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' };

function commissionOn(base: number, policy: CommissionPolicy): number {
  if (base <= 0) return 0;
  return policy.mode === 'PERCENT' ? Math.floor((base * policy.value) / 100) : policy.value;
}

/** Aperçu affiché au conducteur : « le passager paie X, tu reçois Y après commission Z % ». */
export function computeAmounts(priceXof: number, seats: number, policy: CommissionPolicy): Amounts {
  const price = Number.isFinite(priceXof) && priceXof > 0 ? Math.floor(priceXof) : 0;
  const subtotalXof = price * Math.max(1, seats);
  const raw = commissionOn(subtotalXof, policy);
  if (policy.chargedTo === 'PASSENGER') {
    return { subtotalXof, commissionXof: raw, passengerPaysXof: subtotalXof + raw, driverNetXof: subtotalXof };
  }
  const commissionXof = Math.min(raw, subtotalXof);
  return { subtotalXof, commissionXof, passengerPaysXof: subtotalXof, driverNetXof: subtotalXof - commissionXof };
}

export function describeCommission(policy: CommissionPolicy): string {
  const value = policy.mode === 'PERCENT' ? `${String(policy.value).replace('.', ',')} %` : formatXof(policy.value);
  return `${value}${policy.mode === 'FIXED' ? ' par réservation' : ''}`;
}

/** « le passager paie 1 100 FCFA, tu reçois 1 000 FCFA après commission de 10 % » (phrase de l'aperçu de publication). */
export function previewSentence(priceXof: number, policy: CommissionPolicy): string {
  if (priceXof <= 0) return 'Trajet gratuit : aucun paiement, aucune commission.';
  const a = computeAmounts(priceXof, 1, policy);
  return `Le passager paie ${formatXof(a.passengerPaysXof)}, tu reçois ${formatXof(a.driverNetXof)} après commission (${describeCommission(policy)}).`;
}

export function hoursUntil(departureAt: string | Date, now: Date = new Date()): number {
  return (new Date(departureAt).getTime() - now.getTime()) / 3_600_000;
}

export interface CancellationOutcome {
  refundXof: number;
  penaltyXof: number;
  penaltyPct: number;
}

/**
 * Remboursement si le passager annule. Comme l'API : une pénalité ne s'applique qu'à une réservation déjà acceptée ;
 * une demande encore en attente (payée ou non) est remboursée intégralement.
 */
export function refundOnCancel(opts: { status: string; paidXof: number; hoursBefore: number; policy: CancellationPolicy }): CancellationOutcome {
  const { status, paidXof, hoursBefore, policy } = opts;
  if (paidXof <= 0) return { refundXof: 0, penaltyXof: 0, penaltyPct: 0 };
  if (status !== 'ACCEPTED') return { refundXof: paidXof, penaltyXof: 0, penaltyPct: 0 };
  const tiers = [...policy.tiers].sort((a, b) => b.minHours - a.minHours);
  const tier: CancellationTier | undefined = tiers.find((t) => hoursBefore >= t.minHours) ?? tiers[tiers.length - 1];
  const penaltyPct = tier?.penaltyPct ?? 0;
  const penaltyXof = Math.floor((paidXof * penaltyPct) / 100);
  return { refundXof: paidXof - penaltyXof, penaltyXof, penaltyPct };
}

const hoursLabel = (h: number) => `${String(h).replace('.', ',')} h`;

/** Lignes lisibles du barème : « Plus de 24 h avant le départ : gratuit », « Moins de 2 h : 50 % retenus »… */
export function describeCancellationPolicy(policy: CancellationPolicy): string[] {
  const tiers = [...policy.tiers].sort((a, b) => b.minHours - a.minHours);
  return tiers.map((t, i) => {
    const effect = t.penaltyPct === 0 ? 'annulation gratuite' : `${t.penaltyPct} % du montant retenus`;
    if (t.minHours === 0) {
      const prev = tiers[i - 1];
      return prev ? `Moins de ${hoursLabel(prev.minHours)} avant le départ : ${effect}` : `À tout moment : ${effect}`;
    }
    return `${hoursLabel(t.minHours)} ou plus avant le départ : ${effect}`;
  });
}
