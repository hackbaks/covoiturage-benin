/**
 * Devise et filtre `cancelReason` pour l'application mobile (docs/ETAPE8_CONTRATS_API.md, « Compléments ») :
 * champs ajoutés (non-régression des anciennes réponses) — vraie base PostgreSQL/PostGIS, vraie application HTTP.
 */
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { Fixture, buildServices, resetPolicyVersions } from './helpers';
import { bootApp } from './http-kit';
import { GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

const COTONOU = { lat: 6.3703, lng: 2.3912 };
const PORTO_NOVO = { lat: 6.4969, lng: 2.6289 };
const tomorrow = (hourUtc: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, hourUtc));
};

run('Mobile : devise et filtre cancelReason', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  let http: Awaited<ReturnType<typeof bootApp>>;
  jest.setTimeout(120_000);

  const get = async (path: string, userId: string) => http.api().get(`/api/v1${path}`).set('Authorization', await http.auth(userId));

  beforeAll(async () => {
    await s.prisma.$connect();
    http = await bootApp(s);
  });
  afterAll(async () => {
    await http.app.close();
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  it('réservation : currencyCode à la racine et dans le résumé du trajet (détail et historique), champs historiques intacts', async () => {
    const { driver, pax, booking, trip } = await k.paid({ price: 1500 });
    const detail = (await get(`/reservations/${booking.id}`, pax.id)).body;
    expect(detail).toMatchObject({
      id: booking.id, currencyCode: 'XOF', phase: 'UPCOMING', status: 'PENDING', paymentStatus: 'HELD',
      trip: { id: trip.id, originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', fareXof: 1500, currencyCode: 'XOF', status: 'SCHEDULED' },
      driver: { id: driver.id }, payment: expect.anything(), cancellationPolicy: expect.objectContaining({ version: expect.any(Number) }),
      commissionVersion: expect.any(Number),
    });
    expect(detail.trip.departureAt).toBeTruthy();
    // Le conducteur lit la même réservation avec la même devise.
    expect((await get(`/reservations/${booking.id}`, driver.id)).body).toMatchObject({ currencyCode: 'XOF', trip: { currencyCode: 'XOF' } });

    const history = (await get('/reservations/history', pax.id)).body;
    expect(history.items.find((i: { id: string }) => i.id === booking.id)).toMatchObject({ currencyCode: 'XOF', trip: { id: trip.id, currencyCode: 'XOF', fareXof: 1500 }, paymentStatus: 'HELD' });
  });

  it('réservation : la devise est celle du trajet', async () => {
    const { pax, booking, trip } = await k.paid();
    await s.prisma.trip.update({ where: { id: trip.id }, data: { currencyCode: 'GHS' } });
    const detail = (await get(`/reservations/${booking.id}`, pax.id)).body;
    expect(detail.currencyCode).toBe('GHS');
    expect(detail.trip.currencyCode).toBe('GHS');
    await s.prisma.trip.update({ where: { id: trip.id }, data: { currencyCode: 'XOF' } });
  });

  it('POST /payments/process : PaymentOutcome ajoute currencyCode (succès, rejeu idempotent, échec)', async () => {
    const { driver, trip } = await k.trip({ price: 1000 });
    const { pax, booking } = await k.book(trip.id);
    const key = k.key();
    const body = { bookingId: booking.id, method: 'MTN_MOMO', phone: GOOD_PHONE };
    const post = async (idem: string, payload: object) => http.api().post('/api/v1/payments/process').set('Authorization', await http.auth(pax.id)).set('Idempotency-Key', idem).send(payload);
    const first = await post(key, body).then((r) => (expect(r.status).toBe(201), r.body));
    expect(first).toMatchObject({
      status: 'HELD', bookingStatus: 'PENDING', currencyCode: 'XOF', bookingId: booking.id, method: 'MTN_MOMO',
      amounts: { subtotalXof: 1000, commissionXof: expect.any(Number), passengerPaysXof: expect.any(Number), driverNetXof: expect.any(Number) },
      payerPhoneMasked: expect.any(String), failureReason: null,
    });
    // Rejeu : la réponse rejouée (enregistrée avant l'ajout du champ ou non) porte la même forme.
    expect((await post(key, body)).body).toEqual(first);
    expect(driver.id).toBeTruthy();

    // Échec : le fournisseur simulé refuse un numéro finissant par 0000.
    const { trip: t2 } = await k.trip({ price: 1000 });
    const { pax: pax2, booking: b2 } = await k.book(t2.id);
    const failed = await http.api().post('/api/v1/payments/process').set('Authorization', await http.auth(pax2.id)).set('Idempotency-Key', k.key()).send({ ...body, bookingId: b2.id, phone: '+22997000000' });
    expect(failed.body).toMatchObject({ status: 'FAILED', currencyCode: 'XOF', bookingStatus: 'AWAITING_PAYMENT' });
  });

  it('reçu : currencyCode et commissionVersion figée (alias /payments/:id/receipt compris), champs historiques intacts', async () => {
    const { driver, pax, booking } = await k.paid({ price: 1800 });
    const payment = await k.payment(booking.id);
    const frozen = await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id }, include: { commissionVersion: true } });
    // Une nouvelle version publiée ensuite ne change pas le reçu.
    const before = await s.settings.commissionVersion(DEFAULT_COUNTRY_ID);
    await s.settings.publishCommission(DEFAULT_COUNTRY_ID, { mode: 'PERCENT', value: 8, chargedTo: 'DRIVER' }, { reason: 'Test reçu' });
    try {
      for (const path of [`/receipts/${payment.id}`, `/payments/${payment.id}/receipt`]) {
        for (const who of [pax.id, driver.id]) {
          const r = await get(path, who);
          expect(r.status).toBe(200);
          expect(r.body).toMatchObject({
            currencyCode: 'XOF', commissionVersion: frozen.commissionVersion!.version, paymentId: payment.id, status: 'HELD',
            receiptNumber: expect.stringMatching(/^REC-\d{6}-/), trip: { id: expect.any(String), from: 'Cotonou', to: 'Porto-Novo', seats: 1, pricePerSeatXof: 1800 },
            amounts: expect.objectContaining({ passengerPaysXof: expect.any(Number), refundedXof: 0 }), refunds: [], payout: null,
          });
        }
      }
      expect(frozen.commissionVersion!.version).toBe(before.version);
      expect((await get(`/payments/${payment.id}/receipt`, (await fx.user()).id)).status).toBe(404);
    } finally {
      await resetPolicyVersions(s.prisma);
    }
  });

  it('propositions de remplacement : chaque proposition porte currencyCode', async () => {
    const mk = (driver: { id: string; vehicleId: string }, at: Date, fareXof: number) =>
      s.trips.create(driver.id, { originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO, departureAt: at, seats: 3, fareXof, vehicleId: driver.vehicleId, preexistingDeclared: true });
    const driver = await fx.user({ driver: true });
    const trip = await mk(driver, tomorrow(8), 2000);
    const pax = await fx.user();
    const booking = await s.bookings.create(pax.id, { tripId: trip.id });
    await k.pay(pax, booking.id);
    await s.bookings.accept(driver.id, booking.id);
    await s.trips.cancel(driver.id, trip.id, { search: true });
    const later = await mk(await fx.user({ driver: true }), tomorrow(10), 2000);
    await s.replacement.processPending();

    const res = await get(`/trips/search-alternatives/${booking.id}`, pax.id);
    expect(res.status).toBe(200);
    const offer = res.body.offers.find((o: { tripId: string }) => o.tripId === later.id);
    expect(offer).toMatchObject({
      currencyCode: 'XOF', tripId: later.id, offerId: expect.any(String), expiresAt: expect.any(String),
      trip: { originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', fareXof: 2000, seatsAvailable: 3 },
      driver: { firstName: expect.any(String) }, payment: { newTotalXof: expect.any(Number), deltaXof: 0, topUpRequired: false, refundXof: 0 },
    });
    expect(res.body).toMatchObject({ bookingId: booking.id, status: 'OFFERED', paidXof: expect.any(Number) });
    for (const o of res.body.offers) expect(o.currencyCode).toBe('XOF');
  });

  describe('GET /trips : filtre cancelReason', () => {
    let driver: { id: string; vehicleId: string };
    const byReason: Record<string, string> = {};
    let active: string;

    beforeAll(async () => {
      driver = await fx.user({ driver: true });
      for (const [i, reason] of (['DRIVER', 'DRIVER_SUSPENDED', 'DOCUMENT_EXPIRED', 'ADMIN'] as const).entries()) {
        const t = await fx.trip(driver, 3, 10 + i, 1000);
        await s.prisma.trip.update({ where: { id: t.id }, data: { status: 'CANCELLED', cancelReason: reason, cancelledAt: new Date() } });
        byReason[reason] = t.id;
      }
      // Annulé sans cause connue (rétro-remplissage) et trajet non annulé.
      const legacy = await fx.trip(driver, 3, 20, 1000);
      await s.prisma.trip.update({ where: { id: legacy.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
      byReason.NONE = legacy.id;
      active = (await fx.trip(driver, 3, 30, 1000)).id;
    });

    const ids = async (query: string) => {
      const r = await get(`/trips?take=50${query}`, driver.id);
      expect(r.status).toBe(200);
      return (r.body.items as { id: string }[]).map((i) => i.id).sort();
    };
    const sorted = (...x: string[]) => [...x].sort();

    it('sans filtre : toutes les réponses historiques sont inchangées', async () => {
      const all = await ids('');
      expect(all).toEqual(sorted(...Object.values(byReason), active));
      const r = await get('/trips?take=50', driver.id);
      expect(r.body).toMatchObject({ total: 6, take: 50, skip: 0 });
      expect(r.body.items.find((i: { id: string }) => i.id === byReason.DRIVER)).toMatchObject({ status: 'CANCELLED', cancelReason: 'DRIVER', currencyCode: 'XOF' });
    });

    it('une cause', async () => {
      expect(await ids('&cancelReason=DRIVER_SUSPENDED')).toEqual([byReason.DRIVER_SUSPENDED]);
    });

    it('plusieurs causes : séparées par des virgules ou paramètre répété (même résultat)', async () => {
      const expected = sorted(byReason.DRIVER_SUSPENDED, byReason.DOCUMENT_EXPIRED, byReason.ADMIN);
      expect(await ids('&cancelReason=DRIVER_SUSPENDED,DOCUMENT_EXPIRED,ADMIN')).toEqual(expected);
      expect(await ids('&cancelReason=DRIVER_SUSPENDED&cancelReason=DOCUMENT_EXPIRED&cancelReason=ADMIN')).toEqual(expected);
    });

    it('se combine avec status et le total suit le filtre', async () => {
      expect(await ids('&status=CANCELLED&cancelReason=DRIVER,ADMIN')).toEqual(sorted(byReason.DRIVER, byReason.ADMIN));
      expect(await ids('&status=SCHEDULED&cancelReason=DRIVER')).toEqual([]);
      const r = await get('/trips?cancelReason=DRIVER,ADMIN&take=1', driver.id);
      expect(r.body).toMatchObject({ total: 2, take: 1 });
      expect(r.body.items).toHaveLength(1);
    });

    it('s’applique aussi à /trips/history', async () => {
      const r = await get('/trips/history?cancelReason=ADMIN', driver.id);
      expect(r.status).toBe(200);
      expect(r.body.items.map((i: { id: string }) => i.id)).toEqual([byReason.ADMIN]);
    });

    it('cause inconnue, mal écrite ou vide : 400', async () => {
      for (const q of ['PASSENGER', 'driver', 'DRIVER,NOPE', '', ',']) {
        expect((await get(`/trips?cancelReason=${q}`, driver.id)).status).toBe(400);
      }
    });

    it('ne montre jamais les trajets d’un autre conducteur', async () => {
      const other = await fx.user({ driver: true });
      expect(await (async () => (await get('/trips?cancelReason=DRIVER,ADMIN,DRIVER_SUSPENDED,DOCUMENT_EXPIRED', other.id)).body.items)()).toEqual([]);
    });
  });
});
