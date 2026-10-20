/** Règles financières versionnées (RM-008, REC-025) : la commission et l'annulation acceptées à la réservation ne changent plus. */
import { BadRequestException, ConflictException } from '@nestjs/common';
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { DEFAULT_CANCELLATION, DEFAULT_COMMISSION } from '../src/payments/money';
import { Fixture, buildServices, deleteTestCountries, resetPolicyVersions } from './helpers';
import { GOOD_PHONE, paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const BJ = DEFAULT_COUNTRY_ID;
const FIXED_PASSENGER = { mode: 'FIXED', value: 150, chargedTo: 'PASSENGER' } as const;
const tick = () => new Promise((r) => setTimeout(r, 5));

run('Règles financières versionnées (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const created: string[] = [];

  jest.setTimeout(120_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    await resetPolicyVersions(s.prisma);
  });
  afterEach(() => resetPolicyVersions(s.prisma));
  afterAll(async () => {
    try {
      await fx.cleanup();
      await resetPolicyVersions(s.prisma);
      await deleteTestCountries(s.prisma, created);
    } finally {
      await s.prisma.$disconnect();
    }
  });

  describe('versions', () => {
    it('la version 1 du Bénin reprend les valeurs par défaut', async () => {
      expect(await s.settings.commissionVersion()).toMatchObject({ version: 1, policy: DEFAULT_COMMISSION });
      expect((await s.settings.cancellationVersion()).policy.tiers).toEqual(DEFAULT_CANCELLATION.tiers);
    });

    it('publier ajoute une version et garde l’historique, du plus récent au plus ancien', async () => {
      const finance = await fx.admin('FINANCE');
      const v2 = await s.settings.publishCommission(BJ, FIXED_PASSENGER, { adminId: finance.id, reason: 'Test de versionnement' });
      expect(v2).toMatchObject({ version: 2, createdBy: finance.id, reason: 'Test de versionnement' });
      expect(await s.settings.commission()).toMatchObject({ mode: 'FIXED', value: 150, chargedTo: 'PASSENGER' });
      const history = await s.settings.commissionVersions();
      expect(history.map((h) => h.version)).toEqual([2, 1]);
      expect(history[1]).toMatchObject({ mode: 'PERCENT', value: 10 }); // l'ancienne version reste intacte

      await s.settings.publishCancellation(BJ, { tiers: [{ minHours: 0, penaltyPct: 100 }] }, { adminId: finance.id });
      expect((await s.settings.cancellationVersions()).map((h) => h.version)).toEqual([2, 1]);
    });

    it('une version publiée ne peut ni être modifiée ni supprimée (écriture seule)', async () => {
      const v1 = await s.settings.commissionVersion();
      await expect(s.prisma.commissionPolicyVersion.update({ where: { id: v1.id }, data: { value: 1 } })).rejects.toThrow(/écriture seule/);
      await expect(s.prisma.commissionPolicyVersion.delete({ where: { id: v1.id } })).rejects.toThrow(/écriture seule/);
      const c1 = await s.settings.cancellationVersion();
      await expect(s.prisma.cancellationPolicyVersion.update({ where: { id: c1.id }, data: { reason: 'x' } })).rejects.toThrow(/écriture seule/);
      await expect(s.prisma.cancellationPolicyVersion.delete({ where: { id: c1.id } })).rejects.toThrow(/écriture seule/);
    });

    it('refuse une politique invalide, y compris directement en base', async () => {
      await expect(s.settings.publishCommission(BJ, { mode: 'PERCENT', value: 80, chargedTo: 'DRIVER' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.settings.publishCommission(BJ, { mode: 'FIXED', value: 12.5, chargedTo: 'DRIVER' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.settings.publishCancellation(BJ, { tiers: [] })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.settings.publishCancellation(BJ, { tiers: [{ minHours: 5, penaltyPct: 10 }] })).rejects.toBeInstanceOf(BadRequestException);
      // Le garde-fou de la base tient même si le code est contourné.
      await expect(
        s.prisma.commissionPolicyVersion.create({ data: { countryId: BJ, version: 99, mode: 'PERCENT', value: 80, chargedTo: 'DRIVER', effectiveFrom: new Date() } }),
      ).rejects.toThrow();
      await expect(
        s.prisma.cancellationPolicyVersion.create({ data: { countryId: BJ, version: 99, tiers: [], effectiveFrom: new Date() } }),
      ).rejects.toThrow();
    });

    it('une version programmée n’est en vigueur qu’à sa date, et rien ne peut la précéder', async () => {
      const at = new Date(Date.now() + 3_600_000);
      const v2 = await s.settings.publishCommission(BJ, { mode: 'PERCENT', value: 20, chargedTo: 'DRIVER' }, { effectiveFrom: at });
      expect((await s.settings.commissionVersion()).version).toBe(1);
      expect((await s.settings.commissionVersion(BJ, new Date(at.getTime() + 1000))).version).toBe(v2.version);

      await expect(s.settings.publishCommission(BJ, FIXED_PASSENGER)).rejects.toBeInstanceOf(ConflictException); // « maintenant » précède la version programmée
      await expect(s.settings.publishCommission(BJ, FIXED_PASSENGER, { effectiveFrom: new Date(Date.now() - 3_600_000) })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.settings.publishCommission(BJ, FIXED_PASSENGER, { effectiveFrom: new Date(Date.now() + 400 * 86_400_000) })).rejects.toBeInstanceOf(BadRequestException);
    });

    it('deux publications simultanées prennent deux numéros distincts', async () => {
      const results = await Promise.allSettled([
        s.settings.publishCommission(BJ, { mode: 'PERCENT', value: 11, chargedTo: 'DRIVER' }),
        s.settings.publishCommission(BJ, { mode: 'PERCENT', value: 12, chargedTo: 'DRIVER' }),
        s.settings.publishCommission(BJ, { mode: 'PERCENT', value: 13, chargedTo: 'DRIVER' }),
      ]);
      expect(results.every((r) => r.status === 'fulfilled')).toBe(true);
      expect((await s.settings.commissionVersions()).map((v) => v.version)).toEqual([4, 3, 2, 1]);
    });

    it('un nouveau pays naît avec les règles du pays par défaut', async () => {
      const admin = await fx.admin('SUPER_ADMIN');
      const ne = await s.countries.createCountry(admin.id, { isoCode: 'NE', name: 'Niger', currencyCode: 'XOF', timezone: 'Africa/Niamey' });
      created.push(ne.id);
      expect(await s.settings.commissionVersion(ne.id)).toMatchObject({ version: 1, policy: DEFAULT_COMMISSION });
      expect((await s.settings.cancellationVersion(ne.id)).policy.tiers).toEqual(DEFAULT_CANCELLATION.tiers);
    });
  });

  describe('réservations', () => {
    it('une réservation fige les versions en vigueur à sa création', async () => {
      const { trip } = await k.trip({ price: 1000 });
      const a = await k.book(trip.id);
      const [c, x] = [await s.settings.commissionVersion(), await s.settings.cancellationVersion()];
      expect(a.booking).toMatchObject({ commissionVersionId: c.id, cancellationVersionId: x.id });
      expect(c.version).toBe(1);
    });

    it('REC-025 : une commission modifiée après la réservation ne change pas son montant', async () => {
      const { trip } = await k.trip({ price: 1000 });
      const a = await k.book(trip.id);
      const v2 = await s.settings.publishCommission(BJ, FIXED_PASSENGER, { reason: 'Nouvelle politique' });
      await k.pay(a.pax, a.booking.id);
      // La réservation a accepté 10 % à la charge du conducteur : c'est ce qui est facturé, pas les 150 FCFA du passager.
      expect(await k.payment(a.booking.id)).toMatchObject({ subtotalXof: 1000, commissionXof: 100, passengerPaysXof: 1000, driverNetXof: 900 });

      // Une réservation créée après la modification applique la nouvelle version.
      const b = await k.book(trip.id);
      expect(b.booking.commissionVersionId).toBe(v2.id);
      await k.pay(b.pax, b.booking.id);
      expect(await k.payment(b.booking.id)).toMatchObject({ commissionXof: 150, passengerPaysXof: 1150, driverNetXof: 1000 });
    });

    it('une nouvelle demande après annulation reprend les règles du moment', async () => {
      const { trip } = await k.trip({ price: 1000 });
      const a = await k.book(trip.id);
      await s.bookings.cancel(a.pax.id, a.booking.id);
      const v2 = await s.settings.publishCommission(BJ, FIXED_PASSENGER);
      const again = await s.bookings.create(a.pax.id, { tripId: trip.id, seats: 1 });
      expect(again.id).toBe(a.booking.id);
      expect(again.commissionVersionId).toBe(v2.id);
    });

    it('le barème d’annulation accepté s’applique, pas celui du jour', async () => {
      // Réservée sous le barème par défaut : à moins de 2 h du départ, 50 % de pénalité.
      const old = await k.accepted({ price: 1000, hours: 1.5 });
      await s.settings.publishCancellation(BJ, { tiers: [{ minHours: 0, penaltyPct: 100 }] }, { reason: 'Barème strict' });
      const res = await s.bookings.cancel(old.pax.id, old.booking.id);
      expect(res).toMatchObject({ cancelled: true, refund: { refundXof: 500, penaltyXof: 500 } });

      // Réservée après la modification : 100 % de pénalité.
      const { driver, trip } = await k.trip({ price: 1000, hours: 1.5 });
      const fresh = await k.book(trip.id);
      await k.pay(fresh.pax, fresh.booking.id);
      await s.bookings.accept(driver.id, fresh.booking.id);
      const strict = await s.bookings.cancel(fresh.pax.id, fresh.booking.id);
      expect(strict).toMatchObject({ cancelled: true, refund: { refundXof: 0, penaltyXof: 1000 } });
    });

    it('la pénalité est partagée avec la commission figée de la réservation', async () => {
      const { pax, booking } = await k.accepted({ price: 1000, hours: 1.5 });
      await s.settings.publishCommission(BJ, { mode: 'PERCENT', value: 50, chargedTo: 'DRIVER' });
      await s.bookings.cancel(pax.id, booking.id);
      // Pénalité 50 % = 500 FCFA, commission figée 10 % : la plateforme garde 50, le conducteur reçoit 450.
      const payout = await s.prisma.payout.findFirstOrThrow({ where: { payment: { bookingId: booking.id } } });
      expect(payout.amountXof).toBe(450);
    });

    it('la modification du nombre de places utilise la commission figée', async () => {
      const { pax, booking } = await k.accepted({ price: 1000 });
      await s.settings.publishCommission(BJ, { mode: 'FIXED', value: 300, chargedTo: 'PASSENGER' });
      await s.changes.changeSeats(pax.id, booking.id, 2, new Date(), { key: k.key(), method: 'MTN_MOMO', phone: GOOD_PHONE });
      // 10 % du conducteur sur 2 000, pas 300 FCFA à la charge du passager.
      expect(await k.payment(booking.id)).toMatchObject({ passengerPaysXof: 2000, commissionXof: 200, driverNetXof: 1800 });
    });

    it('un remboursement manuel partiel utilise aussi la commission figée', async () => {
      const { booking } = await k.accepted({ price: 1000 });
      await s.settings.publishCommission(BJ, { mode: 'PERCENT', value: 50, chargedTo: 'DRIVER' });
      const finance = await fx.admin('FINANCE');
      const payment = await k.payment(booking.id);
      const res = await s.payments.refundManually(finance.id, payment.id, { amountXof: 400, reason: 'Geste commercial' });
      expect(res).toMatchObject({ refundXof: 400, penaltyXof: 600 });
      // Les 600 FCFA conservés sont partagés avec la commission figée (10 % = 60), pas celle du jour (50 % = 300).
      const entry = await s.prisma.ledgerEntry.findFirstOrThrow({ where: { paymentId: payment.id, type: 'COMMISSION' } });
      expect(entry.amountXof).toBe(60);
    });

    it('une réservation d’avant le versionnement retrouve la version qui était en vigueur à sa création', async () => {
      const { trip } = await k.trip({ price: 1000 });
      const a = await k.book(trip.id);
      await tick();
      await s.settings.publishCommission(BJ, FIXED_PASSENGER);
      await s.prisma.booking.update({ where: { id: a.booking.id }, data: { commissionVersionId: null, cancellationVersionId: null } });
      expect((await s.settings.commissionForBooking(a.booking.id)).version).toBe(1);
      expect((await s.settings.cancellationForBooking(a.booking.id)).version).toBe(1);
      await k.pay(a.pax, a.booking.id);
      expect(await k.payment(a.booking.id)).toMatchObject({ commissionXof: 100, passengerPaysXof: 1000 });
    });

    it('le devis annonce les versions qui s’appliqueront', async () => {
      const { trip } = await k.trip({ price: 1000 });
      await s.settings.publishCommission(BJ, FIXED_PASSENGER);
      const quote = await s.payments.quote(trip.id, 1);
      expect(quote).toMatchObject({ commissionVersion: 2, cancellationVersion: 1, commissionXof: 150, passengerPaysXof: 1150 });
    });
  });
});
