import { CancellationPolicy, CommissionPolicy, computeAmounts } from './money';

export interface Quote {
  priceXof: number;
  seats: number;
  subtotalXof: number;
  commissionXof: number;
  /** Montant total débité du passager. */
  passengerPaysXof: number;
  driverNetXof: number;
  commission: CommissionPolicy;
  /** Faux pour un trajet gratuit ou si le paiement intégré est désactivé : la réservation part directement au conducteur. */
  paymentRequired: boolean;
  cancellationPolicy: CancellationPolicy;
}

/** Devis affiché au passager avant de réserver : prix, commission et total, avec la politique d'annulation. */
export function buildQuote(
  input: { priceXof: number | null; seats: number; paymentsEnabled: boolean },
  commission: CommissionPolicy,
  cancellationPolicy: CancellationPolicy,
): Quote {
  const priceXof = input.priceXof ?? 0;
  const amounts = computeAmounts(priceXof, input.seats, commission);
  return {
    priceXof,
    seats: input.seats,
    ...amounts,
    commission,
    paymentRequired: input.paymentsEnabled && amounts.passengerPaysXof > 0,
    cancellationPolicy,
  };
}
