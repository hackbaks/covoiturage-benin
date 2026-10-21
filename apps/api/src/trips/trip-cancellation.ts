import { CancelCause, Prisma } from '@prisma/client';

type Db = Prisma.TransactionClient;

/** Motif des remboursements mis en file quand le conducteur (ou la suspension) annule un trajet. */
export const TRIP_CANCELLED_REFUND_REASON = 'TRIP_CANCELLED_BY_DRIVER';
/** Préfixe des remboursements faits à l'issue d'une recherche de remplacement sans suite (`REPLACEMENT_REFUND_EXPIRED`…). */
export const REPLACEMENT_REFUND_PREFIX = 'REPLACEMENT_REFUND';

/** Causes d'annulation qui viennent d'une suspension du conducteur (administrateur, ou pièce expirée). */
export const SUSPENSION_CAUSES: readonly CancelCause[] = ['DRIVER_SUSPENDED', 'DOCUMENT_EXPIRED'];

export interface TripRefundSummary {
  /** Passagers (réservations) dont le paiement a été remboursé à cause de l'annulation. */
  refundedPassengers: number;
  /** Montant remboursé, en unité entière de la devise du trajet. */
  refundedXof: number;
}

export const NO_REFUNDS: TripRefundSummary = { refundedPassengers: 0, refundedXof: 0 };

/** Clause qui retient les remboursements dus à l'annulation d'un trajet (et non à une modification de places, etc.). */
export const CANCELLATION_REFUND_WHERE: Prisma.RefundWhereInput = {
  OR: [{ reason: TRIP_CANCELLED_REFUND_REASON }, { reason: { startsWith: REPLACEMENT_REFUND_PREFIX } }],
};

/**
 * Remboursements dus à l'annulation, par trajet : nombre de passagers remboursés et montant. Lus dans les remboursements
 * eux-mêmes (donc y compris ceux faits plus tard, quand la recherche de remplacement n'a rien donné). Un paiement déplacé
 * vers un trajet de remplacement n'est pas un remboursement.
 */
export async function refundsByTrip(db: Pick<Db, 'refund'>, tripIds: readonly string[]): Promise<Map<string, TripRefundSummary>> {
  const out = new Map<string, TripRefundSummary>();
  if (!tripIds.length) return out;
  const rows = await db.refund.findMany({
    where: { AND: [CANCELLATION_REFUND_WHERE, { payment: { booking: { tripId: { in: [...tripIds] } } } }] },
    select: { amountXof: true, payment: { select: { bookingId: true, booking: { select: { tripId: true } } } } },
  });
  const passengers = new Map<string, Set<string>>();
  for (const r of rows) {
    const tripId = r.payment.booking.tripId;
    const acc = out.get(tripId) ?? { refundedPassengers: 0, refundedXof: 0 };
    acc.refundedXof += r.amountXof;
    out.set(tripId, acc);
    (passengers.get(tripId) ?? passengers.set(tripId, new Set()).get(tripId)!).add(r.payment.bookingId);
  }
  for (const [tripId, set] of passengers) out.get(tripId)!.refundedPassengers = set.size;
  return out;
}

/** Somme de résumés (suspension en cours : tous les trajets annulés par elle). */
export function sumRefunds(list: Iterable<TripRefundSummary>): TripRefundSummary {
  const total = { ...NO_REFUNDS };
  for (const r of list) {
    total.refundedPassengers += r.refundedPassengers;
    total.refundedXof += r.refundedXof;
  }
  return total;
}

/** Cause d'annulation correspondant à la cause d'une suspension de conducteur (rattrapage des trajets restés publiés). */
export function causeOfSuspension(suspendedFor: 'ADMIN' | 'DOCUMENT_EXPIRED' | null | undefined): CancelCause {
  return suspendedFor === 'DOCUMENT_EXPIRED' ? 'DOCUMENT_EXPIRED' : 'DRIVER_SUSPENDED';
}
