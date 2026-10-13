import type { PaymentStatus } from '@prisma/client';

export interface PaymentAmounts {
  status: PaymentStatus;
  passengerPaysXof: number;
  refundedXof: number;
  driverNetXof: number;
}

/**
 * Plafond de ce qui peut être reversé au conducteur pour un paiement (spécification 14.4) :
 *  - trajet réalisé (RELEASED) : le net du conducteur, commission déjà déduite ;
 *  - annulation avec pénalité (remboursement partiel) : la part conservée, c'est-à-dire ce qui a été collecté moins ce qui a été remboursé ;
 *  - tout autre état (séquestre, litige, échec, remboursement intégral) : rien.
 */
export function maxPayable(p: PaymentAmounts): number {
  if (p.status === 'RELEASED') return p.driverNetXof;
  if (p.status === 'PARTIALLY_REFUNDED') return Math.max(0, p.passengerPaysXof - p.refundedXof);
  return 0;
}

/** Refuse tout reversement qui dépasserait le plafond, compte tenu de ce qui a déjà été payé. */
export function payoutViolation(amountXof: number, alreadyPaidXof: number, payment: PaymentAmounts): string | null {
  if (!Number.isInteger(amountXof) || amountXof <= 0) return 'Montant de reversement invalide';
  const cap = maxPayable(payment);
  if (alreadyPaidXof + amountXof > cap) {
    return `Reversement de ${amountXof} FCFA supérieur au montant reversable (${cap - alreadyPaidXof} FCFA)`;
  }
  return null;
}
