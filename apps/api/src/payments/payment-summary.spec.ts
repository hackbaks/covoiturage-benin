import { aggregatePaymentStatus, earningsByTrip, noEarnings, passengerPaymentView } from './payment-summary';

describe('passengerPaymentView', () => {
  it('rien sans paiement', () => {
    expect(passengerPaymentView(null)).toBeNull();
  });
  it('montant payé net des remboursements pour les fonds collectés', () => {
    expect(passengerPaymentView({ id: 'p', status: 'HELD', passengerPaysXof: 2000, refundedXof: 0 })).toMatchObject({ paidXof: 2000 });
    expect(passengerPaymentView({ id: 'p', status: 'PARTIALLY_REFUNDED', passengerPaysXof: 2000, refundedXof: 500 })).toMatchObject({ paidXof: 1500, refundedXof: 500 });
  });
  it('zéro payé quand le paiement a échoué, est en cours ou a été remboursé en totalité', () => {
    for (const status of ['FAILED', 'PENDING', 'REFUNDED']) {
      expect(passengerPaymentView({ id: 'p', status, passengerPaysXof: 2000, refundedXof: status === 'REFUNDED' ? 2000 : 0 })?.paidXof).toBe(0);
    }
  });
});

describe('earningsByTrip', () => {
  it('additionne reversements, montants versés et fonds en séquestre par trajet', () => {
    const map = earningsByTrip([
      { tripId: 't1', status: 'RELEASED', driverNetXof: 1800, payout: { status: 'PAID', amountXof: 1800 } },
      { tripId: 't1', status: 'RELEASED', driverNetXof: 900, payout: { status: 'PENDING', amountXof: 900 } },
      { tripId: 't1', status: 'HELD', driverNetXof: 450, payout: null },
      { tripId: 't2', status: 'DISPUTED', driverNetXof: 700, payout: null },
    ]);
    expect(map.get('t1')).toEqual({ earnedXof: 2700, paidOutXof: 1800, pendingXof: 450 });
    expect(map.get('t2')).toEqual({ earnedXof: 0, paidOutXof: 0, pendingXof: 700 });
  });
  it('ignore un reversement échoué et compte la part conservée après une annulation', () => {
    const map = earningsByTrip([
      { tripId: 't1', status: 'RELEASED', driverNetXof: 1800, payout: { status: 'FAILED', amountXof: 1800 } },
      { tripId: 't1', status: 'PARTIALLY_REFUNDED', driverNetXof: 1800, payout: { status: 'PENDING', amountXof: 90 } },
    ]);
    expect(map.get('t1')).toEqual({ earnedXof: 90, paidOutXof: 0, pendingXof: 0 });
  });
  it('un trajet sans paiement n’a aucun revenu', () => {
    expect(noEarnings()).toEqual({ earnedXof: 0, paidOutXof: 0, pendingXof: 0 });
  });
});

describe('aggregatePaymentStatus', () => {
  it('aucun paiement : null', () => {
    expect(aggregatePaymentStatus([])).toBeNull();
  });
  it('le statut le plus préoccupant l’emporte', () => {
    expect(aggregatePaymentStatus(['RELEASED', 'DISPUTED', 'HELD'])).toBe('DISPUTED');
    expect(aggregatePaymentStatus(['REFUNDED', 'HELD'])).toBe('HELD');
    expect(aggregatePaymentStatus(['FAILED', 'REFUNDED'])).toBe('REFUNDED');
  });
});
