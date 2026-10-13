/** Résumés d'argent pour les historiques (spécification 12) : fonctions pures, montants en FCFA entiers. */

export interface PaymentLike {
  id: string;
  status: string;
  passengerPaysXof: number;
  refundedXof: number;
}

/** Statuts pour lesquels le passager a réellement payé quelque chose (fonds en séquestre, libérés ou conservés en partie). */
const COLLECTED = ['HELD', 'RELEASED', 'DISPUTED', 'PARTIALLY_REFUNDED'];

/** Vue passager d'un paiement : statut et montant effectivement payé (net des remboursements déjà décidés). */
export function passengerPaymentView(p: PaymentLike | null | undefined) {
  if (!p) return null;
  return {
    id: p.id,
    status: p.status,
    totalXof: p.passengerPaysXof,
    refundedXof: p.refundedXof,
    paidXof: COLLECTED.includes(p.status) ? p.passengerPaysXof - p.refundedXof : 0,
  };
}

export interface DriverPaymentRow {
  status: string;
  driverNetXof: number;
  tripId: string;
  payout: { status: string; amountXof: number } | null;
}

export interface TripEarnings {
  /** Revenu acquis : reversements programmés ou versés (trajet réalisé, ou part conservée après une annulation). */
  earnedXof: number;
  /** Déjà versé sur le compte Mobile Money du conducteur. */
  paidOutXof: number;
  /** En séquestre ou en litige : pas encore acquis. */
  pendingXof: number;
}

const ZERO: TripEarnings = { earnedXof: 0, paidOutXof: 0, pendingXof: 0 };

/** Revenus du conducteur par trajet, calculés depuis les paiements et leurs reversements (jamais depuis le prix affiché). */
export function earningsByTrip(rows: DriverPaymentRow[]): Map<string, TripEarnings> {
  const out = new Map<string, TripEarnings>();
  for (const r of rows) {
    const acc = out.get(r.tripId) ?? ZERO;
    const payout = r.payout && r.payout.status !== 'FAILED' ? r.payout : null;
    out.set(r.tripId, {
      earnedXof: acc.earnedXof + (payout?.amountXof ?? 0),
      paidOutXof: acc.paidOutXof + (payout?.status === 'PAID' ? payout.amountXof : 0),
      pendingXof: acc.pendingXof + (r.status === 'HELD' || r.status === 'DISPUTED' ? r.driverNetXof : 0),
    });
  }
  return out;
}

export const noEarnings = (): TripEarnings => ({ ...ZERO });

/** Du plus préoccupant au moins : un seul statut résume les paiements d'un trajet pour les listes de l'administration. */
const STATUS_PRIORITY = ['DISPUTED', 'PENDING', 'HELD', 'RELEASED', 'PARTIALLY_REFUNDED', 'REFUNDED', 'FAILED'];

export function aggregatePaymentStatus(statuses: readonly string[]): string | null {
  return STATUS_PRIORITY.find((s) => statuses.includes(s)) ?? null;
}
