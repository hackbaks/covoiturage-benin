/**
 * Règles d'argent côté interface : miroir de apps/api/src/payments/money.ts (mêmes formules, mêmes messages d'erreur).
 * Sert à valider avant envoi et à prévisualiser l'effet d'une politique sur un exemple. L'API reste seule juge :
 * elle revalide tout et c'est son calcul qui s'applique aux paiements.
 */
export type CommissionMode = 'PERCENT' | 'FIXED';
export type CommissionPayer = 'DRIVER' | 'PASSENGER';

export interface CommissionPolicy {
  mode: CommissionMode;
  value: number;
  chargedTo: CommissionPayer;
}

export interface CancellationTier {
  minHours: number;
  penaltyPct: number;
}

export interface CancellationPolicy {
  tiers: CancellationTier[];
}

export const MAX_PERCENT_COMMISSION = 50;
export const MAX_TIERS = 8;
export const MAX_PAYOUT_DELAY_HOURS = 720;

export const COMMISSION_MODE_LABELS: Record<CommissionMode, string> = { PERCENT: 'Pourcentage du prix', FIXED: 'Montant fixe par réservation' };
export const COMMISSION_PAYER_LABELS: Record<CommissionPayer, string> = {
  DRIVER: 'Le conducteur (déduite de son reversement)',
  PASSENGER: 'Le passager (ajoutée au prix)',
};

export function validateCommissionPolicy(p: CommissionPolicy): string | null {
  if (p.mode !== 'PERCENT' && p.mode !== 'FIXED') return 'Mode de commission inconnu';
  if (p.chargedTo !== 'DRIVER' && p.chargedTo !== 'PASSENGER') return 'Le payeur de la commission doit être le conducteur ou le passager';
  if (!Number.isFinite(p.value) || p.value < 0) return 'La commission doit être positive ou nulle';
  if (p.mode === 'PERCENT' && p.value > MAX_PERCENT_COMMISSION) return `Le pourcentage de commission ne peut pas dépasser ${MAX_PERCENT_COMMISSION} %`;
  if (p.mode === 'FIXED' && !Number.isInteger(p.value)) return 'Une commission fixe est un nombre entier de FCFA';
  return null;
}

export function validateCancellationPolicy(p: CancellationPolicy): string | null {
  const t = p.tiers;
  if (!Array.isArray(t) || t.length === 0) return 'Au moins un palier est requis';
  if (t.length > MAX_TIERS) return `Au plus ${MAX_TIERS} paliers`;
  for (let i = 0; i < t.length; i++) {
    if (!Number.isFinite(t[i].minHours) || t[i].minHours < 0) return 'Les durées des paliers doivent être positives ou nulles';
    if (!Number.isInteger(t[i].penaltyPct) || t[i].penaltyPct < 0 || t[i].penaltyPct > 100) return 'Une pénalité est un pourcentage entier entre 0 et 100';
    if (i > 0 && t[i].minHours >= t[i - 1].minHours) return 'Les paliers doivent être classés du plus long au plus court délai';
  }
  if (t[t.length - 1].minHours !== 0) return 'Le dernier palier doit commencer à 0 h (départ imminent ou dépassé)';
  return null;
}

export function validatePayoutDelay(hours: number): string | null {
  if (!Number.isInteger(hours) || hours < 0 || hours > MAX_PAYOUT_DELAY_HOURS) {
    return `Le délai est un nombre entier d’heures entre 0 et ${MAX_PAYOUT_DELAY_HOURS}`;
  }
  return null;
}

// ----------------------------------------------------------------- aperçus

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

/** Montants d'une réservation d'exemple. Renvoie `null` si les entrées ne permettent aucun calcul (jamais d'exception à l'affichage). */
export function previewAmounts(priceXof: number, seats: number, policy: CommissionPolicy): Amounts | null {
  if (!Number.isInteger(priceXof) || priceXof < 0 || !Number.isInteger(seats) || seats < 1) return null;
  if (validateCommissionPolicy(policy)) return null;
  const subtotalXof = priceXof * seats;
  const raw = commissionOn(subtotalXof, policy);
  if (policy.chargedTo === 'PASSENGER') return { subtotalXof, commissionXof: raw, passengerPaysXof: subtotalXof + raw, driverNetXof: subtotalXof };
  const commissionXof = Math.min(raw, subtotalXof);
  return { subtotalXof, commissionXof, passengerPaysXof: subtotalXof, driverNetXof: subtotalXof - commissionXof };
}

export interface RefundPreview {
  refundXof: number;
  penaltyXof: number;
  penaltyPct: number;
}

/** Effet d'une annulation par le passager `hoursBeforeDeparture` heures avant le départ. */
export function previewRefund(paidXof: number, hoursBeforeDeparture: number, policy: CancellationPolicy): RefundPreview | null {
  if (!Number.isFinite(paidXof) || paidXof < 0 || !Number.isFinite(hoursBeforeDeparture) || validateCancellationPolicy(policy)) return null;
  if (paidXof === 0) return { refundXof: 0, penaltyXof: 0, penaltyPct: 0 };
  const tiers = [...policy.tiers].sort((a, b) => b.minHours - a.minHours);
  const tier = tiers.find((t) => hoursBeforeDeparture >= t.minHours) ?? tiers[tiers.length - 1];
  const penaltyXof = Math.floor((paidXof * tier.penaltyPct) / 100);
  return { refundXof: paidXof - penaltyXof, penaltyXof, penaltyPct: tier.penaltyPct };
}

// ---------------------------------------------------------------- formulaires

const num = (v: FormDataEntryValue | null): number => {
  const text = String(v ?? '').trim().replace(',', '.');
  return text === '' ? Number.NaN : Number(text);
};

export function commissionFromForm(form: FormData): CommissionPolicy {
  return { mode: String(form.get('mode')) as CommissionMode, value: num(form.get('value')), chargedTo: String(form.get('chargedTo')) as CommissionPayer };
}

/** Lit les lignes `minHours-N` / `penaltyPct-N` ; une ligne entièrement vide est ignorée, une ligne à moitié remplie est une erreur. */
export function tiersFromForm(form: FormData): CancellationTier[] {
  const tiers: CancellationTier[] = [];
  for (let i = 0; i < MAX_TIERS; i++) {
    const hours = String(form.get(`minHours-${i}`) ?? '').trim();
    const pct = String(form.get(`penaltyPct-${i}`) ?? '').trim();
    if (!hours && !pct) continue;
    if (!hours || !pct) throw new Error(`Palier ${i + 1} : renseignez la durée et la pénalité.`);
    tiers.push({ minHours: num(hours), penaltyPct: num(pct) });
  }
  return tiers;
}

export const PAYOUT_DELAY_FIELD = 'delayHours';
export const payoutDelayFromForm = (form: FormData): number => num(form.get(PAYOUT_DELAY_FIELD));

export function formatPercent(value: number): string {
  return `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 }).format(value)} %`;
}
