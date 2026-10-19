/** Une exception du connecteur est un résultat inconnu : le paiement reste en attente, jamais échoué à tort. */
import { Fixture, buildServices } from './helpers';
import { GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Paiement : exception du connecteur (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    s.provider.outage = false;
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  it('panne de l’opérateur pendant le débit : paiement PENDING (pas FAILED), réservation en attente de paiement', async () => {
    const { trip } = await k.trip({ price: 1000 });
    const { pax, booking } = await k.book(trip.id);
    s.provider.outage = true;
    let outcome;
    try {
      outcome = await k.pay(pax, booking.id, GOOD_PHONE);
    } finally {
      s.provider.outage = false;
    }
    expect(outcome.status).toBe('PENDING');
    expect(outcome.failureReason).toBeNull();
    expect(await k.payment(booking.id)).toMatchObject({ status: 'PENDING', failureReason: null });
    expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).status).toBe('AWAITING_PAYMENT');
  });
});
