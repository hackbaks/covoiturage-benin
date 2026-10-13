/** Contrats attendus par le back-office (apps/admin/src/lib) : incidents, remplacements, notifications, sécurité, listes. */
import { Fixture, buildServices } from './helpers';
import { bootApp } from './http-kit';
import { paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Contrats du back-office (HTTP, PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  let http: Awaited<ReturnType<typeof bootApp>>;
  jest.setTimeout(120_000);

  beforeAll(async () => {
    await s.prisma.$connect();
    http = await bootApp(s);
  });
  afterAll(async () => {
    await http.app.close();
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const get = async (userId: string, path: string) => http.api().get(`/api/v1${path}`).set('Authorization', await http.auth(userId));

  describe('incidents', () => {
    it('accepte le vocabulaire du back-office : statuts, escalade, note interne, résolution par « action »', async () => {
      const { pax, driver, booking } = await k.accepted({ price: 1000 });
      const support = await fx.admin('SUPPORT');
      const user = await http.auth(pax.id);
      const staff = await http.auth(support.id);
      const created = await http.api().post('/api/v1/incidents').set('Authorization', user)
        .send({ category: 'GPS', severity: 'MEDIUM', description: 'Le suivi GPS ne fonctionnait pas du tout.', bookingId: booking.id }).expect(201);
      const id = created.body.id;

      // Liste et dossier côté équipe : « reporter » (prénom + initiale), « targetId », jamais de téléphone
      const list = await get(support.id, '/incidents?status=RECEIVED');
      expect(list.body.items.find((i: any) => i.id === id)).toMatchObject({ category: 'GPS', severity: 'MEDIUM', status: 'OPEN', reporter: { firstName: expect.any(String) } });
      const detail = await get(support.id, `/incidents/${id}`);
      expect(detail.body).toMatchObject({ id, status: 'OPEN', description: expect.any(String), reporterId: pax.id, targetId: driver.id, reporter: { id: pax.id } });
      expect(JSON.stringify(detail.body)).not.toMatch(/\+229/);

      // Note interne : visible de l'équipe, jamais de l'auteur, aucune notification
      await http.api().post(`/api/v1/incidents/${id}/message`).set('Authorization', staff).send({ message: 'Note : vérifier les traces GPS', internal: true }).expect(201);
      await http.api().post(`/api/v1/incidents/${id}/message`).set('Authorization', user).send({ message: 'Je veux ajouter un détail.', internal: true }).expect(403);
      await http.api().post(`/api/v1/incidents/${id}/message`).set('Authorization', staff).send({}).expect(400);
      await http.api().post(`/api/v1/incidents/${id}/message`).set('Authorization', staff).send({ message: 'Pouvez-vous préciser l’heure ?' }).expect(201);
      const staffThread = (await get(support.id, `/incidents/${id}`)).body.messages;
      expect(staffThread).toMatchObject([{ internal: true, fromStaff: true }, { internal: false, fromStaff: true }]);
      const authorThread = (await get(pax.id, `/incidents/${id}`)).body.messages;
      expect(authorThread).toHaveLength(1);
      expect(JSON.stringify(authorThread)).not.toContain('traces GPS');
      expect(await s.prisma.notification.count({ where: { userId: pax.id, type: 'INCIDENT_MESSAGE', channel: 'PUSH' } })).toBe(1);

      // Statuts et escalade : {status, escalated, escalationReason}
      await http.api().put(`/api/v1/incidents/${id}`).set('Authorization', staff).send({ status: 'INVESTIGATING' }).expect(200);
      expect((await s.prisma.report.findUniqueOrThrow({ where: { id } })).status).toBe('IN_REVIEW');
      await http.api().put(`/api/v1/incidents/${id}`).set('Authorization', staff).send({ status: 'INVESTIGATING', escalated: true }).expect(400); // motif obligatoire
      await http.api().put(`/api/v1/incidents/${id}`).set('Authorization', staff).send({ status: 'INVESTIGATING', escalated: true, escalationReason: 'Danger pour les passagers' }).expect(200);
      expect(await s.prisma.report.findUniqueOrThrow({ where: { id } })).toMatchObject({ severity: 'CRITICAL', status: 'IN_REVIEW' });
      await http.api().put(`/api/v1/incidents/${id}`).set('Authorization', staff).send({ status: 'RECEIVED' }).expect(409); // pas de retour à « Reçu »

      // Résolution : {resolution, action}
      await http.api().post(`/api/v1/incidents/${id}/resolve`).set('Authorization', staff).send({ resolution: 'court', action: 'NONE' }).expect(400);
      await http.api().post(`/api/v1/incidents/${id}/resolve`).set('Authorization', staff).send({ resolution: 'Panne GPS confirmée, aucun préjudice.', action: 'NONE' }).expect(200);
      expect(await s.prisma.report.findUniqueOrThrow({ where: { id } })).toMatchObject({ status: 'RESOLVED', resolution: 'Panne GPS confirmée, aucun préjudice.' });
    });

    it('fonds déjà dégelés par la finance : la clôture sans mouvement d’argent est permise', async () => {
      const { pax, booking } = await k.accepted({ price: 2000 });
      const support = await fx.admin('SUPPORT');
      const finance = await fx.admin('FINANCE');
      const created = await http.api().post('/api/v1/incidents').set('Authorization', await http.auth(pax.id))
        .send({ category: 'PAYMENT', severity: 'MEDIUM', description: 'Montant débité incorrect, merci de vérifier.', bookingId: booking.id }).expect(201);
      expect(created.body.paymentFrozen).toBe(true);
      const body = { resolution: 'Dossier traité par la finance, clôture.', action: 'NONE' };
      await http.api().post(`/api/v1/incidents/${created.body.id}/resolve`).set('Authorization', await http.auth(support.id)).send(body).expect(400);
      await s.payments.releaseDispute(finance.id, (await k.payment(booking.id)).id);
      await http.api().post(`/api/v1/incidents/${created.body.id}/resolve`).set('Authorization', await http.auth(support.id)).send(body).expect(200);
    });
  });

  describe('listes et suivi', () => {
    it('remplacements : champs attendus (cause, route, passager, propositions, remboursement)', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const day = new Date();
      const at = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + 20, 8));
      const trip = await s.trips.create(driver.id, {
        originLabel: 'Parakou', destinationLabel: 'Natitingou', origin: { lat: 9.3372, lng: 2.6303 }, destination: { lat: 10.3042, lng: 1.3796 },
        departureAt: at, seats: 2, fareXof: 1000, vehicleId: driver.vehicleId, preexistingDeclared: true,
      });
      const booking = await s.bookings.create(pax.id, { tripId: trip.id });
      await k.pay(pax, booking.id);
      await s.bookings.accept(driver.id, booking.id);
      await s.trips.cancel(driver.id, trip.id, { search: true });
      await s.replacement.processPending();

      const support = await fx.admin('SUPPORT');
      const res = await get(support.id, '/admin/replacements?take=100');
      const item = res.body.items.find((i: any) => i.bookingId === booking.id);
      expect(item).toMatchObject({
        cause: 'DRIVER_CANCELLED', status: 'REFUNDED', route: 'Parakou → Natitingou', passenger: { firstName: expect.any(String) },
        refundXof: 1000, tripId: trip.id, offers: [],
      });
      expect(item.departureAt).toBeTruthy();
      expect(JSON.stringify(item)).not.toMatch(/\+229/);
    });

    it('statistiques de notifications : total, byChannel, byType ; envoi ciblé {userId, channel} ; sécurité à plat', async () => {
      const support = await fx.admin('SUPPORT');
      const root = await fx.admin('SUPER_ADMIN');
      const target = await fx.user();
      const staff = await http.auth(support.id);
      const sent = await http.api().post('/api/v1/notifications/send').set('Authorization', staff).send({ userId: target.id, channel: 'SMS', title: 'Bonjour', body: 'Message de test' }).expect(200);
      expect(sent.body.recipients).toBe(1);
      expect(await s.prisma.notification.count({ where: { userId: target.id, channel: 'SMS', type: 'ADMIN_MESSAGE' } })).toBe(1);
      expect(await s.prisma.notification.count({ where: { userId: target.id, channel: 'IN_APP', type: 'ADMIN_MESSAGE' } })).toBe(1);
      await http.api().post('/api/v1/notifications/send').set('Authorization', staff).send({ channel: 'SMS', title: 'Bonjour', body: 'Message de test' }).expect(400);
      await http.api().post('/api/v1/notifications/send').set('Authorization', staff).send({ userId: target.id, channel: 'FAX', title: 'Bonjour', body: 'Message de test' }).expect(400);

      const stats = await get(support.id, '/admin/notifications/stats');
      expect(stats.body.total).toBeGreaterThan(0);
      expect(stats.body.byChannel.SMS).toMatchObject({ sent: expect.any(Number), failed: expect.any(Number), queued: expect.any(Number) });
      expect(stats.body.byType.ADMIN_MESSAGE).toMatchObject({ queued: expect.any(Number) });

      const security = await get(root.id, '/admin/security/summary');
      for (const key of ['failedPayments', 'stalePendingPayments', 'blockedPayouts', 'frozenPayouts', 'failedPayouts', 'openDisputes', 'failedRefunds']) {
        expect(typeof security.body[key]).toBe('number');
      }
    });

    it('listes d’administration : paymentStatus des trajets et réservations, disputedAt des évaluations à modérer', async () => {
      const { driver, pax, booking, trip } = await k.accepted({ price: 1000 });
      const support = await fx.admin('SUPPORT');
      const moderator = await fx.admin('MODERATION');

      const trips = await get(support.id, `/admin/trips?driverId=${driver.id}`);
      expect(trips.body.items.find((t: any) => t.id === trip.id)).toMatchObject({ paymentStatus: 'HELD' });
      expect(trips.body.items[0]).not.toHaveProperty('bookings');
      const detail = await get(support.id, `/admin/trips/${trip.id}`);
      expect(detail.body).toMatchObject({ paymentStatus: 'HELD', bookings: [{ id: booking.id, paymentStatus: 'HELD' }] });

      await k.runTrip(driver.id, trip.id, trip.departureAt);
      const review = await s.reviews.createForTrip(pax.id, trip.id, { rating: 2, comment: 'Trajet décevant' });
      await s.reviews.dispute(driver.id, review.id, 'Commentaire injuste');
      const pending = await get(moderator.id, '/admin/reviews/pending');
      const row = pending.body.find((r: any) => r.id === review.id);
      expect(row).toBeTruthy();
      expect(row.disputedAt).toBeTruthy();
    });
  });
});
