import type { ReservationDetailV2 } from '../api/stage8-passenger-a';
import { formatDateTime } from '../lib/datetime';
import { formatCountdown } from '../lib/countdown';

export type StepState = 'done' | 'current' | 'todo';
export interface RequestStep {
  key: string;
  title: string;
  detail: string;
  state: StepState;
}

/** Une demande « Sur demande » attend la réponse du conducteur. */
export const isAwaitingDriver = (b: Pick<ReservationDetailV2, 'status'>): boolean => b.status === 'PENDING';

/** Étapes d'une demande en attente : uniquement des faits connus de l'API (date de la demande, échéance de réponse). */
export function requestSteps(b: Pick<ReservationDetailV2, 'createdAt' | 'expiresAt' | 'driver'>, remainingMs: number | null): RequestStep[] {
  const name = b.driver.firstName ?? 'le conducteur';
  const deadline = b.expiresAt
    ? `Réponse attendue au plus tard le ${formatDateTime(b.expiresAt)}${remainingMs !== null && remainingMs > 0 ? ` (il reste ${formatCountdown(remainingMs)})` : ''}.`
    : `En attente de la réponse de ${name}.`;
  return [
    { key: 'sent', title: 'Demande envoyée', detail: formatDateTime(b.createdAt), state: 'done' },
    { key: 'answer', title: 'Réponse du conducteur', detail: deadline, state: 'current' },
    { key: 'confirmed', title: 'Réservation confirmée', detail: `Dès que ${name} accepte votre demande.`, state: 'todo' },
  ];
}

/** Trajet annulé par le conducteur : l'API n'indique pas le motif (suspension, pièce expirée…), le texte reste neutre. */
export const cancelledByDriver = (b: Pick<ReservationDetailV2, 'status' | 'trip' | 'cancelledBy'>): boolean =>
  b.status === 'CANCELLED' && b.trip.status === 'CANCELLED' && b.cancelledBy !== 'PASSENGER';

/** Montant à rembourser connu de l'API pour une réservation annulée (payé net des remboursements déjà décidés, sinon total payé). */
export function refundableXof(b: Pick<ReservationDetailV2, 'payment'>): number | null {
  const p = b.payment;
  if (!p) return null;
  const amount = p.paidXof > 0 ? p.paidXof : p.refundedXof > 0 ? p.refundedXof : 0;
  return amount > 0 ? amount : null;
}
