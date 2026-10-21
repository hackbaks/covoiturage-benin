import { NO_REFUNDS, causeOfSuspension, refundsByTrip, sumRefunds } from './trip-cancellation';

describe('causeOfSuspension', () => {
  it('une pièce expirée donne DOCUMENT_EXPIRED, toute autre suspension DRIVER_SUSPENDED', () => {
    expect(causeOfSuspension('DOCUMENT_EXPIRED')).toBe('DOCUMENT_EXPIRED');
    expect(causeOfSuspension('ADMIN')).toBe('DRIVER_SUSPENDED');
    expect(causeOfSuspension(null)).toBe('DRIVER_SUSPENDED');
  });
});

describe('refundsByTrip', () => {
  it('compte les passagers (une réservation une seule fois) et somme les montants par trajet', async () => {
    const refund = { findMany: jest.fn().mockResolvedValue([
      { amountXof: 1000, payment: { bookingId: 'b1', booking: { tripId: 't1' } } },
      { amountXof: 500, payment: { bookingId: 'b1', booking: { tripId: 't1' } } },
      { amountXof: 2000, payment: { bookingId: 'b2', booking: { tripId: 't1' } } },
      { amountXof: 700, payment: { bookingId: 'b3', booking: { tripId: 't2' } } },
    ]) };
    const m = await refundsByTrip({ refund } as never, ['t1', 't2', 't3']);
    expect(m.get('t1')).toEqual({ refundedPassengers: 2, refundedXof: 3500 });
    expect(m.get('t2')).toEqual({ refundedPassengers: 1, refundedXof: 700 });
    expect(m.get('t3')).toBeUndefined();
    // Seuls les remboursements dus à l'annulation sont lus.
    expect(JSON.stringify(refund.findMany.mock.calls[0][0].where)).toContain('TRIP_CANCELLED_BY_DRIVER');
  });

  it('aucun trajet : aucune requête', async () => {
    const refund = { findMany: jest.fn() };
    expect((await refundsByTrip({ refund } as never, [])).size).toBe(0);
    expect(refund.findMany).not.toHaveBeenCalled();
  });
});

describe('sumRefunds', () => {
  it('additionne, et vaut zéro sans trajet', () => {
    expect(sumRefunds([])).toEqual(NO_REFUNDS);
    expect(sumRefunds([{ refundedPassengers: 1, refundedXof: 10 }, { refundedPassengers: 2, refundedXof: 5 }])).toEqual({ refundedPassengers: 3, refundedXof: 15 });
  });
});
