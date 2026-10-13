import { Amounts } from './money';

/** Ajustement d'un paiement dont les fonds sont en séquestre : rien, remboursement de la différence ou complément à prélever. */
export type Adjustment =
  | { kind: 'NONE'; next: Amounts }
  | { kind: 'REFUND'; amountXof: number; next: Amounts }
  | { kind: 'CHARGE'; amountXof: number; next: Amounts };

/** Compare le paiement en séquestre au montant visé. La commission du nouveau montant vient de `computeAmounts`. */
export function planAdjustment(current: Amounts, target: Amounts): Adjustment {
  const delta = target.passengerPaysXof - current.passengerPaysXof;
  if (delta === 0) return { kind: 'NONE', next: target };
  return delta > 0 ? { kind: 'CHARGE', amountXof: delta, next: target } : { kind: 'REFUND', amountXof: -delta, next: target };
}

/**
 * Montants proportionnels à un changement de places (diminution) : chaque composante est réduite au prorata,
 * « payé = net conducteur + commission » reste vrai, et jamais plus que le montant d'origine.
 */
export function proportionalAmounts(current: Amounts, fromSeats: number, toSeats: number): Amounts {
  if (fromSeats <= 0 || toSeats < 0 || toSeats > fromSeats) throw new RangeError('Réduction proportionnelle impossible');
  const scale = (n: number) => Math.floor((n * toSeats) / fromSeats);
  const passengerPaysXof = scale(current.passengerPaysXof);
  const commissionXof = Math.min(scale(current.commissionXof), passengerPaysXof);
  return { subtotalXof: scale(current.subtotalXof), commissionXof, passengerPaysXof, driverNetXof: passengerPaysXof - commissionXof };
}

/**
 * Plan pour un changement du nombre de places. Une diminution ne doit jamais coûter plus cher et une augmentation
 * jamais rembourser : si la politique de commission a changé depuis le paiement, on retombe sur le prorata.
 */
export function planSeatChange(current: Amounts, target: Amounts, fromSeats: number, toSeats: number): Adjustment {
  const plan = planAdjustment(current, target);
  if (toSeats < fromSeats && plan.kind !== 'REFUND') {
    return planAdjustment(current, proportionalAmounts(current, fromSeats, toSeats));
  }
  if (toSeats > fromSeats && plan.kind !== 'CHARGE') return { kind: 'NONE', next: current };
  return plan;
}
