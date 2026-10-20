/** Suspension d'un conducteur : ses trajets à venir sont annulés, passagers prévenus et remboursés — PostGIS réel. */
import { ConflictException } from '@nestjs/common';
import { AdminDriversService } from '../src/admin/admin-drivers.service';
import { DocumentExpiryService } from '../src/drivers/document-expiry.service';
import { bootApp } from './http-kit';
import { paymentKit } from './payments.helpers';
import { Fixture, buildTripServices, hours, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const DAY = 86_400_000;

run('Suspension d’un conducteur et trajets à venir (PostGIS)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const adminDrivers = new AdminDriversService(s.prisma, s.storage, s.audit, s.settings, s.trips);
  const expiry = new DocumentExpiryService(s.prisma, { get: () => 30 } as never, s.settings, s.trips);
  let admin: { id: string };

  const trip = (id: string) => s.prisma.trip.findUniqueOrThrow({ where: { id } });
  const booking = (id: string) => s.prisma.booking.findUniqueOrThrow({ where: { id } });
  const payment = (bookingId: string) => s.prisma.payment.findFirstOrThrow({ where: { bookingId }, orderBy: { createdAt: 'desc' } });
  const notes = (userId: string, type: string) => s.prisma.notification.findMany({ where: { userId, type } });

  /** Un conducteur avec trois passagers : accepté et payé, en attente de décision et payé, en attente de paiement. */
  async function scenario() {
    const driver = await fx.user({ driver: true });
    const [accepted, pending, unpaid] = [await fx.user(), await fx.user(), await fx.user()];
    const t = await makeTrip(s, driver, { fare: 1000, seats: 3, hours: 4 });
    const a = await s.bookings.create(accepted.id, { tripId: t.id });
    await k.pay(accepted, a.id);
    await s.bookings.accept(driver.id, a.id);
    const p = await s.bookings.create(pending.id, { tripId: t.id });
    await k.pay(pending, p.id);
    const u = await s.bookings.create(unpaid.id, { tripId: t.id });
    return { driver, trip: t, accepted, pending, unpaid, a, p, u };
  }

  jest.setTimeout(120_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    admin = await fx.admin('SUPER_ADMIN');
  });
  afterAll(async () => {
    try {
      await fx.cleanup();
    } finally {
      await s.prisma.$disconnect();
    }
  });

  describe('suspension par un administrateur', () => {
    it('annule les trajets publiés, prévient les passagers, rembourse ou cherche un remplacement', async () => {
      const x = await scenario();
      const second = await makeTrip(s, x.driver, { fare: 0, hours: 6 });
      const draft = await makeTrip(s, x.driver, { fare: 0, hours: 7, draft: true });

      const res = await adminDrivers.setSuspended(admin.id, x.driver.id, true, 'Plainte de passagers');
      expect(res).toMatchObject({ suspended: true, suspendedFor: 'ADMIN', cancelledTrips: 2, notifiedBookings: 3, searching: 1, failedTrips: [] });

      expect((await trip(x.trip.id)).status).toBe('CANCELLED');
      expect((await trip(second.id)).status).toBe('CANCELLED');
      expect((await trip(draft.id)).status).toBe('DRAFT'); // un brouillon n'engage personne

      // Passager accepté : fonds gardés le temps de chercher un trajet de remplacement, puis remboursé à défaut.
      expect(await booking(x.a.id)).toMatchObject({ status: 'CANCELLED', cancelledBy: 'DRIVER' });
      expect(await payment(x.a.id)).toMatchObject({ status: 'HELD' });
      const replacementCase = await s.prisma.replacementCase.findFirstOrThrow({ where: { bookingId: x.a.id } });
      expect(replacementCase).toMatchObject({ status: 'SEARCHING', reason: 'DRIVER_UNAVAILABLE' });
      await s.replacement.processCase(replacementCase.id);
      expect(await payment(x.a.id)).toMatchObject({ status: 'REFUNDED', refundedXof: 1000 });

      // Demande en attente de décision : remboursée tout de suite, en totalité.
      expect(await booking(x.p.id)).toMatchObject({ status: 'CANCELLED' });
      expect(await payment(x.p.id)).toMatchObject({ status: 'REFUNDED', refundedXof: 1000 });
      expect(await s.prisma.refund.count({ where: { paymentId: (await payment(x.p.id)).id } })).toBe(1);
      // Demande jamais payée : simplement fermée.
      expect(await booking(x.u.id)).toMatchObject({ status: 'CANCELLED' });
      expect(await s.prisma.payment.count({ where: { bookingId: x.u.id } })).toBe(0);

      for (const pax of [x.accepted, x.pending, x.unpaid]) expect(await notes(pax.id, 'TRIP_CANCELLED')).not.toHaveLength(0);
      expect(await notes(x.driver.id, 'DRIVER_TRIPS_CANCELLED')).toHaveLength(1);
      const audit = await s.prisma.auditLog.findFirstOrThrow({ where: { actorId: admin.id, action: 'DRIVER_SUSPENDED', targetId: x.driver.id } });
      expect(audit.metadata).toMatchObject({ reason: 'Plainte de passagers', cancelledTrips: 2, notifiedBookings: 3, searching: 1, failedTrips: [] });
    });

    it('ne touche ni un trajet en cours, ni un trajet terminé, ni ceux d’un autre conducteur', async () => {
      const driver = await fx.user({ driver: true });
      const other = await fx.user({ driver: true });
      const running = await makeTrip(s, driver, { fare: 0, hours: 3 });
      const pax = await fx.user();
      await s.bookings.create(pax.id, { tripId: running.id });
      await s.bookings.startTrip(driver.id, running.id, new Date(running.departureAt.getTime() - 10 * 60_000));
      const done = await makeTrip(s, driver, { fare: 0, hours: 5 });
      await s.prisma.trip.update({ where: { id: done.id }, data: { status: 'COMPLETED' } });
      const theirs = await makeTrip(s, other, { fare: 0, hours: 3 });
      const mine = await makeTrip(s, driver, { fare: 0, hours: 8 });

      const res = await adminDrivers.setSuspended(admin.id, driver.id, true, 'Contrôle');
      expect(res).toMatchObject({ cancelledTrips: 1 });
      expect((await trip(running.id)).status).toBe('IN_PROGRESS');
      expect((await trip(done.id)).status).toBe('COMPLETED');
      expect((await trip(theirs.id)).status).toBe('SCHEDULED');
      expect((await trip(mine.id)).status).toBe('CANCELLED');
    });

    it('une réactivation ne ressuscite pas les trajets annulés, mais le conducteur peut publier de nouveau', async () => {
      const driver = await fx.user({ driver: true });
      const t = await makeTrip(s, driver, { fare: 0 });
      await adminDrivers.setSuspended(admin.id, driver.id, true, 'Contrôle');
      await expect(makeTrip(s, driver, { fare: 0, hours: 5 })).rejects.toBeDefined(); // suspendu : plus de publication
      const back = await adminDrivers.setSuspended(admin.id, driver.id, false);
      expect(back).toMatchObject({ suspended: false, suspendedFor: null });
      expect(back).not.toHaveProperty('cancelledTrips');
      expect((await trip(t.id)).status).toBe('CANCELLED');
      expect((await makeTrip(s, driver, { fare: 0, hours: 5 })).status).toBe('SCHEDULED');
    });

    it('rejouer la suspension n’annule rien de plus et ne double aucun remboursement', async () => {
      const x = await scenario();
      await adminDrivers.setSuspended(admin.id, x.driver.id, true, 'Plainte');
      const again = await adminDrivers.setSuspended(admin.id, x.driver.id, true, 'Plainte');
      expect(again).toMatchObject({ cancelledTrips: 0, notifiedBookings: 0 });
      expect(await s.prisma.refund.count({ where: { paymentId: (await payment(x.p.id)).id } })).toBe(1);
      expect(await notes(x.driver.id, 'DRIVER_TRIPS_CANCELLED')).toHaveLength(1); // pas de notification pour zéro trajet
    });
  });

  describe('garde-fou de réservation', () => {
    it('un conducteur suspendu, ou dont le compte l’est, n’accepte plus de réservation', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const t = await makeTrip(s, driver, { fare: 0 });
      // Suspension posée sans que l'annulation soit passée (ou échouée) : le trajet ne doit pourtant plus se réserver.
      await s.prisma.driver.update({ where: { userId: driver.id }, data: { suspended: true, suspendedFor: 'ADMIN' } });
      await expect(s.bookings.create(pax.id, { tripId: t.id })).rejects.toBeInstanceOf(ConflictException);
      await s.prisma.driver.update({ where: { userId: driver.id }, data: { suspended: false, suspendedFor: null } });
      await s.prisma.user.update({ where: { id: driver.id }, data: { status: 'SUSPENDED' } });
      await expect(s.bookings.create(pax.id, { tripId: t.id })).rejects.toBeInstanceOf(ConflictException);
      await s.prisma.user.update({ where: { id: driver.id }, data: { status: 'ACTIVE' } });
      expect((await s.bookings.create(pax.id, { tripId: t.id })).status).toBe('PENDING');
    });

    it('un dossier simplement en cours d’examen ne ferme pas ses trajets', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const t = await makeTrip(s, driver, { fare: 0 });
      await s.prisma.driver.update({ where: { userId: driver.id }, data: { verificationStatus: 'UNDER_REVIEW' } });
      expect((await s.bookings.create(pax.id, { tripId: t.id })).status).toBe('PENDING');
    });
  });

  describe('suspension automatique (pièce expirée)', () => {
    it('suspend, annule les trajets à venir et le consigne', async () => {
      const x = await scenario();
      await s.prisma.driverDocument.updateMany({ where: { driverId: x.driver.id, type: 'DRIVING_LICENSE' }, data: { expiresAt: new Date(Date.now() - DAY) } });
      await expiry.suspendExpired();

      expect(await s.prisma.driver.findUniqueOrThrow({ where: { userId: x.driver.id } })).toMatchObject({ suspended: true, suspendedFor: 'DOCUMENT_EXPIRED' });
      expect((await trip(x.trip.id)).status).toBe('CANCELLED');
      expect(await booking(x.a.id)).toMatchObject({ status: 'CANCELLED' });
      expect(await payment(x.p.id)).toMatchObject({ status: 'REFUNDED' });
      const log = await s.prisma.auditLog.findFirstOrThrow({ where: { actorId: null, action: 'DRIVER_TRIPS_CANCELLED', targetId: x.driver.id } });
      expect(log.metadata).toMatchObject({ cause: 'DRIVER_AUTO_SUSPENDED_EXPIRED_DOCUMENT', cancelledTrips: 1, notifiedBookings: 3 });
      expect(await notes(x.driver.id, 'DRIVER_TRIPS_CANCELLED')).toHaveLength(1);
      expect(await notes(x.driver.id, 'DOCUMENT_EXPIRED')).toHaveLength(1);
    });
  });

  describe('erreurs et rattrapage', () => {
    it('une erreur sur un trajet n’empêche pas les autres, et le rattrapage quotidien reprend le reste', async () => {
      const driver = await fx.user({ driver: true });
      const [t1, t2, t3] = [await makeTrip(s, driver, { fare: 0, hours: 3 }), await makeTrip(s, driver, { fare: 0, hours: 4 }), await makeTrip(s, driver, { fare: 0, hours: 5 })];
      const original = s.trips.cancel.bind(s.trips);
      const spy = jest.spyOn(s.trips, 'cancel').mockImplementation(async (userId, tripId, opts) => {
        if (tripId === t2.id) throw new Error('panne simulée');
        return original(userId, tripId, opts);
      });
      let res;
      try {
        res = await adminDrivers.setSuspended(admin.id, driver.id, true, 'Plainte');
      } finally {
        spy.mockRestore();
      }
      expect(res).toMatchObject({ cancelledTrips: 2, failedTrips: [t2.id] });
      expect([(await trip(t1.id)).status, (await trip(t2.id)).status, (await trip(t3.id)).status]).toEqual(['CANCELLED', 'SCHEDULED', 'CANCELLED']);
      // Le trajet resté publié n'est pas réservable en attendant (conducteur suspendu).
      await expect(s.bookings.create((await fx.user()).id, { tripId: t2.id })).rejects.toBeInstanceOf(ConflictException);

      expect(await expiry.cancelTripsOfSuspendedDrivers()).toBeGreaterThanOrEqual(1);
      expect((await trip(t2.id)).status).toBe('CANCELLED');
      const audit = await s.prisma.auditLog.findFirstOrThrow({ where: { actorId: null, action: 'DRIVER_TRIPS_CANCELLED', targetId: driver.id } });
      expect(audit.metadata).toMatchObject({ cause: 'CATCH_UP', cancelledTrips: 1 });
    });

    it('le rattrapage reprend les trajets d’un conducteur suspendu avant la règle, et est idempotent', async () => {
      const x = await scenario();
      await s.prisma.driver.update({ where: { userId: x.driver.id }, data: { suspended: true, suspendedFor: 'ADMIN' } }); // suspension « ancienne »
      expect((await trip(x.trip.id)).status).toBe('SCHEDULED');
      expect(await expiry.cancelTripsOfSuspendedDrivers()).toBeGreaterThanOrEqual(1);
      expect((await trip(x.trip.id)).status).toBe('CANCELLED');
      expect(await payment(x.p.id)).toMatchObject({ status: 'REFUNDED' });
      const refunds = await s.prisma.refund.count({ where: { paymentId: (await payment(x.p.id)).id } });
      await expiry.cancelTripsOfSuspendedDrivers();
      expect(await s.prisma.refund.count({ where: { paymentId: (await payment(x.p.id)).id } })).toBe(refunds);
    });

    it('le rattrapage ne touche pas un conducteur en règle', async () => {
      const driver = await fx.user({ driver: true });
      const t = await makeTrip(s, driver, { fare: 0 });
      await expiry.cancelTripsOfSuspendedDrivers();
      expect((await trip(t.id)).status).toBe('SCHEDULED');
    });
  });

  describe('suspension d’un utilisateur', () => {
    it('applique le même traitement : remplacement proposé aux passagers acceptés, remboursements, sessions révoquées', async () => {
      const x = await scenario();
      const res = await s.adminUsers.setSuspended(admin.id, x.driver.id, true, 'Compte frauduleux');
      expect(res).toMatchObject({ status: 'SUSPENDED', cancelledTrips: 1 });
      expect((await trip(x.trip.id)).status).toBe('CANCELLED');
      expect(await s.prisma.replacementCase.count({ where: { bookingId: x.a.id } })).toBe(1);
      expect(await payment(x.p.id)).toMatchObject({ status: 'REFUNDED' });
    });
  });

  describe('HTTP', () => {
    it('la suspension d’un conducteur renvoie le bilan, réservée aux rôles habilités', async () => {
      const kit = await bootApp(s);
      try {
        const moderator = await kit.auth((await fx.admin('MODERATION')).id);
        const support = await kit.auth((await fx.admin('SUPPORT')).id);
        const x = await scenario();
        const url = `/api/v1/admin/drivers/${x.driver.id}/suspension`;
        await kit.api().post(url).send({ suspended: true, reason: 'Plainte' }).expect(401);
        await kit.api().post(url).set('Authorization', support).send({ suspended: true, reason: 'Plainte' }).expect(403);
        const ok = await kit.api().post(url).set('Authorization', moderator).send({ suspended: true, reason: 'Plainte' });
        expect([200, 201]).toContain(ok.status);
        expect(ok.body).toMatchObject({ suspended: true, cancelledTrips: 1, notifiedBookings: 3, searching: 1, failedTrips: [] });
        expect((await trip(x.trip.id)).status).toBe('CANCELLED');
      } finally {
        await kit.app.close();
      }
    });
  });
});
