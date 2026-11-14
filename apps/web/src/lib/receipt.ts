import type { Receipt } from './api-types';
import { formatDateTime } from './datetime';
import { formatXof } from './format';

/** Texte du reçu, partageable tel quel (mêmes lignes que le mobile). */
export function receiptText(r: Receipt): string {
  const lines = [
    `Reçu ${r.receiptNumber}`,
    `Émis le ${formatDateTime(r.issuedAt)}`,
    `Trajet : ${r.trip.from} → ${r.trip.to} (${formatDateTime(r.trip.departureAt)})`,
    `${r.trip.seats} place(s) × ${formatXof(r.trip.pricePerSeatXof)}`,
    `Total payé : ${formatXof(r.amounts.passengerPaysXof)}`,
    `Commission de la plateforme : ${formatXof(r.amounts.commissionXof)}`,
  ];
  if (r.amounts.refundedXof > 0) lines.push(`Remboursé : ${formatXof(r.amounts.refundedXof)}`);
  return lines.join('\n');
}
