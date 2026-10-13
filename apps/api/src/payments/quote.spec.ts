import { DEFAULT_CANCELLATION, DEFAULT_COMMISSION } from './money';
import { buildQuote } from './quote';

describe('buildQuote', () => {
  it('commission à la charge du conducteur : le passager paie le prix, le conducteur reçoit le net', () => {
    const q = buildQuote({ priceXof: 2000, seats: 2, paymentsEnabled: true }, DEFAULT_COMMISSION, DEFAULT_CANCELLATION);
    expect(q).toMatchObject({ subtotalXof: 4000, commissionXof: 400, passengerPaysXof: 4000, driverNetXof: 3600, paymentRequired: true });
  });

  it('commission à la charge du passager : ajoutée au total', () => {
    const q = buildQuote({ priceXof: 1000, seats: 1, paymentsEnabled: true }, { mode: 'FIXED', value: 150, chargedTo: 'PASSENGER' }, DEFAULT_CANCELLATION);
    expect(q).toMatchObject({ passengerPaysXof: 1150, driverNetXof: 1000, commissionXof: 150 });
  });

  it('un trajet gratuit ou un paiement désactivé ne demande aucun paiement', () => {
    expect(buildQuote({ priceXof: 0, seats: 1, paymentsEnabled: true }, DEFAULT_COMMISSION, DEFAULT_CANCELLATION)).toMatchObject({
      passengerPaysXof: 0,
      paymentRequired: false,
    });
    expect(buildQuote({ priceXof: null, seats: 1, paymentsEnabled: true }, DEFAULT_COMMISSION, DEFAULT_CANCELLATION).priceXof).toBe(0);
    expect(buildQuote({ priceXof: 1500, seats: 1, paymentsEnabled: false }, DEFAULT_COMMISSION, DEFAULT_CANCELLATION).paymentRequired).toBe(false);
  });

  it('joint la politique d’annulation et la commission pour la transparence', () => {
    const q = buildQuote({ priceXof: 500, seats: 1, paymentsEnabled: true }, DEFAULT_COMMISSION, DEFAULT_CANCELLATION);
    expect(q.cancellationPolicy.tiers).toHaveLength(3);
    expect(q.commission).toEqual(DEFAULT_COMMISSION);
  });
});
