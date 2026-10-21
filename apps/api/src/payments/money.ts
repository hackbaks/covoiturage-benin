/**
 * Règles d'argent de la plateforme (spécifications 1, 5, 9 et 14 de FEATURES.md).
 * Fonctions pures, montants en FCFA entiers : aucune fraction de FCFA n'est jamais créée, et
 * « payé = net du conducteur + commission » reste vrai pour toute combinaison.
 */

export type CommissionMode = 'PERCENT' | 'FIXED';
export type CommissionPayer = 'DRIVER' | 'PASSENGER';

export interface CommissionPolicy {
  mode: CommissionMode;
  /** Pourcentage (0 à 50) ou montant fixe par réservation, en FCFA. */
  value: number;
  chargedTo: CommissionPayer;
}

/** Valeur de départ, à fixer par l'administrateur dans le back-office. */
export const DEFAULT_COMMISSION: CommissionPolicy = { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' };

export interface Amounts {
  subtotalXof: number;
  commissionXof: number;
  passengerPaysXof: number;
  driverNetXof: number;
}

function commissionOn(base: number, policy: CommissionPolicy): number {
  if (base <= 0) return 0;
  return policy.mode === 'PERCENT' ? Math.floor((base * policy.value) / 100) : policy.value;
}

export function computeAmounts(priceXof: number, seats: number, policy: CommissionPolicy): Amounts {
  if (!Number.isInteger(priceXof) || priceXof < 0) throw new RangeError('Le prix doit être un entier positif ou nul');
  if (!Number.isInteger(seats) || seats < 1) throw new RangeError('Le nombre de places doit être au moins 1');

  const subtotalXof = priceXof * seats;
  const raw = commissionOn(subtotalXof, policy);
  if (policy.chargedTo === 'PASSENGER') {
    return { subtotalXof, commissionXof: raw, passengerPaysXof: subtotalXof + raw, driverNetXof: subtotalXof };
  }
  const commissionXof = Math.min(raw, subtotalXof);
  return { subtotalXof, commissionXof, passengerPaysXof: subtotalXof, driverNetXof: subtotalXof - commissionXof };
}

export function validateCommissionPolicy(p: CommissionPolicy): string | null {
  if (p.mode !== 'PERCENT' && p.mode !== 'FIXED') return 'Mode de commission inconnu';
  if (p.chargedTo !== 'DRIVER' && p.chargedTo !== 'PASSENGER') return 'Le payeur de la commission doit être DRIVER ou PASSENGER';
  if (!Number.isFinite(p.value) || p.value < 0) return 'La commission doit être positive ou nulle';
  if (p.mode === 'PERCENT' && p.value > 50) return 'Le pourcentage de commission ne peut pas dépasser 50 %';
  if (p.mode === 'FIXED' && !Number.isInteger(p.value)) return 'Une commission fixe est un nombre entier de FCFA';
  return null;
}

// ------------------------------------------------------------------ annulation

export interface CancellationTier {
  /** Palier applicable quand il reste au moins `minHours` avant le départ. */
  minHours: number;
  penaltyPct: number;
}

export interface CancellationPolicy {
  tiers: CancellationTier[];
}

/** Valeurs de départ : gratuit jusqu'à 24 h avant, 10 % ensuite, 50 % à moins de 2 h. */
export const DEFAULT_CANCELLATION: CancellationPolicy = {
  tiers: [
    { minHours: 24, penaltyPct: 0 },
    { minHours: 2, penaltyPct: 10 },
    { minHours: 0, penaltyPct: 50 },
  ],
};

export interface RefundResult {
  refundXof: number;
  penaltyXof: number;
  penaltyPct: number;
}

export function refundOnPassengerCancel(paidXof: number, hoursBeforeDeparture: number, policy: CancellationPolicy): RefundResult {
  if (paidXof <= 0) return { refundXof: 0, penaltyXof: 0, penaltyPct: 0 };
  const tiers = [...policy.tiers].sort((a, b) => b.minHours - a.minHours);
  const tier = tiers.find((t) => hoursBeforeDeparture >= t.minHours) ?? tiers[tiers.length - 1];
  const penaltyXof = Math.floor((paidXof * tier.penaltyPct) / 100);
  return { refundXof: paidXof - penaltyXof, penaltyXof, penaltyPct: tier.penaltyPct };
}

/** Heures restantes avant le départ : la mesure unique du barème, pour l'annulation réelle comme pour l'aperçu. */
export function hoursBeforeDeparture(departureAt: Date, now: Date): number {
  return (departureAt.getTime() - now.getTime()) / 3_600_000;
}

/** Conditions d'application du barème à une annulation. */
export interface CancellationTerms {
  cancellation: CancellationPolicy;
  hoursBeforeDeparture: number;
}

/**
 * Règle unique « qui subit le barème » : seul le passager qui annule une réservation DÉJÀ ACCEPTÉE (le conducteur s'y est
 * engagé) est remboursé selon le barème ; tout autre cas (demande pas encore acceptée, annulation par le conducteur)
 * est remboursé intégralement, donc sans conditions (`undefined`). Utilisée par l'annulation réelle et par l'aperçu.
 */
export function cancellationTermsFor(input: {
  byPassenger: boolean;
  bookingAccepted: boolean;
  cancellation: CancellationPolicy;
  departureAt: Date;
  now: Date;
}): CancellationTerms | undefined {
  if (!input.byPassenger || !input.bookingAccepted) return undefined;
  return { cancellation: input.cancellation, hoursBeforeDeparture: hoursBeforeDeparture(input.departureAt, input.now) };
}

/** Montant remboursé pour un solde de `remainingXof` : intégral sans conditions, sinon selon le barème et les heures restantes. */
export function refundAmountOnCancel(remainingXof: number, terms?: CancellationTerms): number {
  return terms ? refundOnPassengerCancel(remainingXof, terms.hoursBeforeDeparture, terms.cancellation).refundXof : remainingXof;
}

export interface CancellationTierView {
  minHours: number;
  /** Borne haute (exclue) du palier : le début du palier précédent ; vide pour le palier le plus long. */
  maxHours: number | null;
  /** Part remboursée dans ce palier, en pourcentage du montant payé. */
  refundPercent: number;
}

/** Présentation du barème pour l'affichage : paliers du plus long au plus court délai, avec le pourcentage remboursé. */
export function cancellationTiersView(policy: CancellationPolicy): CancellationTierView[] {
  const tiers = [...policy.tiers].sort((a, b) => b.minHours - a.minHours);
  return tiers.map((t, i) => ({ minHours: t.minHours, maxHours: i === 0 ? null : tiers[i - 1].minHours, refundPercent: 100 - t.penaltyPct }));
}

/** Répartition d'une pénalité d'annulation : au conducteur, commission déduite. */
export function splitPenalty(penaltyXof: number, policy: CommissionPolicy): { driverXof: number; platformXof: number } {
  const platformXof = Math.min(commissionOn(penaltyXof, policy), penaltyXof);
  return { driverXof: penaltyXof - platformXof, platformXof };
}

export function validateCancellationPolicy(p: CancellationPolicy): string | null {
  const t = p.tiers;
  if (!Array.isArray(t) || t.length === 0) return 'Au moins un palier est requis';
  for (let i = 0; i < t.length; i++) {
    if (!Number.isFinite(t[i].minHours) || t[i].minHours < 0) return 'Les durées des paliers doivent être positives ou nulles';
    if (!Number.isInteger(t[i].penaltyPct) || t[i].penaltyPct < 0 || t[i].penaltyPct > 100) return 'Une pénalité est un pourcentage entier entre 0 et 100';
    if (i > 0 && t[i].minHours >= t[i - 1].minHours) return 'Les paliers doivent être classés du plus long au plus court délai';
  }
  if (t[t.length - 1].minHours !== 0) return 'Le dernier palier doit commencer à 0 h (départ imminent ou dépassé)';
  return null;
}

// ------------------------------------------------------------------- paiement

export type PaymentState = 'PENDING' | 'HELD' | 'FAILED' | 'REFUNDED' | 'PARTIALLY_REFUNDED' | 'RELEASED' | 'DISPUTED';

const PAYMENT_TRANSITIONS: Record<PaymentState, PaymentState[]> = {
  PENDING: ['HELD', 'FAILED'],
  HELD: ['RELEASED', 'REFUNDED', 'PARTIALLY_REFUNDED', 'DISPUTED'],
  // Un litige classé sans suite remet les fonds en séquestre (HELD) ; sinon il aboutit à un reversement ou un remboursement.
  DISPUTED: ['HELD', 'RELEASED', 'REFUNDED', 'PARTIALLY_REFUNDED'],
  FAILED: [],
  REFUNDED: [],
  PARTIALLY_REFUNDED: [],
  RELEASED: [],
};

export function canPaymentTransition(from: PaymentState, to: PaymentState): boolean {
  return PAYMENT_TRANSITIONS[from].includes(to);
}
