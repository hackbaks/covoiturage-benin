import { DEFAULT_CANCELLATION } from './money';
import { cancellationRefundXof, previewBookingRefund, refundBookingFunds } from './settlement-ops';

/** Base simulée : un paiement en séquestre ; `queueRefund` relit le paiement puis le met à jour. */
function fakeDb(payment: { id: string; status: string; passengerPaysXof: number; refundedXof: number } | null) {
  const created: { amountXof: number }[] = [];
  const db: any = {
    payment: {
      findFirst: jest.fn().mockResolvedValue(payment),
      findUnique: jest.fn().mockResolvedValue(payment),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    refund: { create: jest.fn(async ({ data }: any) => { created.push(data); return { id: 'r1', ...data }; }) },
    ledgerEntry: { create: jest.fn() },
    payout: { create: jest.fn() },
  };
  return { db, created };
}

const paid = { id: 'p1', status: 'HELD', passengerPaysXof: 2000, refundedXof: 0 };
const ctx = { now: new Date('2026-10-20T00:00:00Z'), commission: { mode: 'PERCENT' as const, value: 10, chargedTo: 'DRIVER' as const }, payoutDelayHours: 24 };

describe('aperçu du remboursement = remboursement réel (même fonction de calcul)', () => {
  it.each([[48], [10], [1], [0.5], [-2]])('à %s h du départ, l’aperçu annonce exactement ce que l’annulation rembourse', async (h) => {
    const terms = { cancellation: DEFAULT_CANCELLATION, hoursBeforeDeparture: h };
    const preview = await previewBookingRefund(fakeDb(paid).db, 'b1', terms);
    const real = fakeDb(paid);
    const queued = await refundBookingFunds(real.db, 'b1', 'PASSENGER_CANCELLED', ctx, terms);
    expect(queued?.refundXof).toBe(preview);
    expect(preview).toBe(cancellationRefundXof(paid, terms));
  });

  it('sans conditions (demande pas encore acceptée, annulation par le conducteur) : remboursement intégral', async () => {
    expect(await previewBookingRefund(fakeDb(paid).db, 'b1')).toBe(2000);
    expect((await refundBookingFunds(fakeDb(paid).db, 'b1', 'DRIVER_CANCELLED', ctx))?.refundXof).toBe(2000);
  });

  it('un remboursement déjà partiel : le barème s’applique au solde restant', async () => {
    const partly = { ...paid, status: 'PARTIALLY_REFUNDED', refundedXof: 500 };
    expect(cancellationRefundXof(partly, { cancellation: DEFAULT_CANCELLATION, hoursBeforeDeparture: 1 })).toBe(750);
  });

  it('aucun paiement retenu en séquestre : null', async () => {
    expect(await previewBookingRefund(fakeDb(null).db, 'b1')).toBeNull();
  });
});
