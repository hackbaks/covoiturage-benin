/** Réservations, cycle du trajet, notifications, messagerie, évaluations et alertes — sur PostGIS réel. */
import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Fixture, buildServices, COTONOU, PORTO_NOVO } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Réservations et cycle de vie (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const minutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  /** Vide la file d'envoi (plusieurs lots de 50 si nécessaire). */
  const drain = async () => {
    for (let i = 0; i < 20 && (await s.notifications.dispatchBatch()) > 0; i++);
  };

  const queued = (userId: string, type: string) => s.prisma.notification.count({ where: { userId, type, channel: 'PUSH' } });

  describe('demande et décision', () => {
    it('crée une demande en attente, sans consommer de place, et prévient le conducteur', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver, 2);
      const b = await s.bookings.create(pax.id, { tripId: trip.id, seats: 1, pickupLabel: 'Carrefour Ganhi' });
      expect(b.status).toBe('PENDING');
      expect(b.expiresAt!.getTime()).toBeLessThan(trip.departureAt.getTime());
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(2);
      expect(await queued(driver.id, 'BOOKING_REQUESTED')).toBe(1);
    });

    it('refuse : doublon, son propre trajet, départ trop proche, conducteur bloqué', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const other = await fx.user();
      const trip = await fx.trip(driver);
      await s.bookings.create(pax.id, { tripId: trip.id });
      await expect(s.bookings.create(pax.id, { tripId: trip.id })).rejects.toBeInstanceOf(ConflictException);
      await expect(s.bookings.create(driver.id, { tripId: trip.id })).rejects.toThrow('propre trajet');
      await expect(s.bookings.create(other.id, { tripId: trip.id }, minutes(trip.departureAt, -10))).rejects.toThrow('trop proche');

      await s.prisma.block.create({ data: { blockerId: driver.id, blockedId: other.id } });
      await expect(s.bookings.create(other.id, { tripId: trip.id })).rejects.toBeInstanceOf(NotFoundException);
    });

    it("l'acceptation consomme la place ; une demande refusée ne peut pas être relancée", async () => {
      const driver = await fx.user({ driver: true });
      const [a, b] = [await fx.user(), await fx.user()];
      const trip = await fx.trip(driver, 3);
      const ba = await s.bookings.create(a.id, { tripId: trip.id, seats: 2 });
      const bb = await s.bookings.create(b.id, { tripId: trip.id });

      await s.bookings.accept(driver.id, ba.id);
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(1);
      await expect(s.bookings.accept(driver.id, ba.id)).rejects.toBeInstanceOf(ConflictException); // déjà acceptée

      await s.bookings.reject(driver.id, bb.id, 'Complet');
      await expect(s.bookings.create(b.id, { tripId: trip.id })).rejects.toThrow('refusée');
      expect(await queued(a.id, 'BOOKING_ACCEPTED')).toBe(1);
      expect(await queued(b.id, 'BOOKING_REJECTED')).toBe(1);
    });

    it('la dernière place ne peut jamais être attribuée deux fois (acceptations simultanées)', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await Promise.all([fx.user(), fx.user(), fx.user(), fx.user()]);
      const trip = await fx.trip(driver, 1);
      const bookings = await Promise.all(pax.map((p) => s.bookings.create(p.id, { tripId: trip.id })));

      const results = await Promise.allSettled(bookings.map((b) => s.bookings.accept(driver.id, b.id)));
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((r) => r.status === 'rejected')).toHaveLength(3);
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(0);
      expect(await s.prisma.booking.count({ where: { tripId: trip.id, status: 'ACCEPTED' } })).toBe(1);
    });

    it("un seul appel gagne si l'acceptation est rejouée en parallèle sur la même demande", async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver, 3);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      const results = await Promise.allSettled([s.bookings.accept(driver.id, b.id), s.bookings.accept(driver.id, b.id), s.bookings.accept(driver.id, b.id)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(2); // une seule place consommée
    });

    it("un tiers ne peut ni accepter ni annuler la réservation d'autrui", async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const intruder = await fx.user({ driver: true });
      const trip = await fx.trip(driver);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await expect(s.bookings.accept(intruder.id, b.id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.bookings.cancel(intruder.id, b.id)).rejects.toBeInstanceOf(NotFoundException);
    });

    it("l'acceptation automatique valide la demande selon la préférence du conducteur", async () => {
      const driver = await fx.user({ driver: true });
      await s.prisma.userPreference.update({ where: { userId: driver.id }, data: { autoAccept: true } });
      const pax = await fx.user();
      const trip = await fx.trip(driver, 2);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      expect(b.status).toBe('ACCEPTED');
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(1);
    });
  });

  describe('annulation et expiration', () => {
    it('une annulation libère la place, trace une annulation tardive et prévient l’autre partie', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver, 2);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, b.id);

      await s.bookings.cancel(pax.id, b.id, minutes(trip.departureAt, -30)); // 30 min avant : tardive
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(2);
      expect(await s.prisma.bookingEvent.count({ where: { bookingId: b.id, type: 'LATE_CANCEL' } })).toBe(1);
      expect(await queued(driver.id, 'BOOKING_CANCELLED')).toBe(1);
      await expect(s.bookings.cancel(pax.id, b.id)).rejects.toBeInstanceOf(ConflictException); // déjà annulée

      // Nouvelle demande possible après annulation
      expect((await s.bookings.create(pax.id, { tripId: trip.id })).status).toBe('PENDING');
    });

    it('annuler une demande en attente ne touche pas aux places', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver, 2);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.cancel(pax.id, b.id);
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(2);
    });

    it("l'expiration passe la demande à EXPIRED, prévient le passager, et empêche l'acceptation", async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.prisma.booking.update({ where: { id: b.id }, data: { expiresAt: new Date(Date.now() - 1000) } });

      await expect(s.bookings.accept(driver.id, b.id)).rejects.toThrow('expiré');
      expect(await s.jobs.expirePending()).toBeGreaterThanOrEqual(1);
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: b.id } })).status).toBe('EXPIRED');
      expect(await queued(pax.id, 'BOOKING_EXPIRED')).toBe(1);
      await s.jobs.expirePending(); // rejouée : aucun doublon
      expect(await queued(pax.id, 'BOOKING_EXPIRED')).toBe(1);
    });

    it("l'annulation du trajet par le conducteur annule les réservations (déjà couvert) et libère les places à 0 passager", async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, b.id);
      expect((await s.trips.cancel(driver.id, trip.id)).notified).toBe(1);
      await expect(s.bookings.create(pax.id, { tripId: trip.id })).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('trajets jamais démarrés', () => {
    it('clôture un trajet resté « programmé » 6 h après le départ, sans toucher aux autres', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const stale = await fx.trip(driver, 2);
      const fresh = await fx.trip(driver, 2, 5);
      const b = await s.bookings.create(pax.id, { tripId: stale.id });
      await s.bookings.accept(driver.id, b.id);
      await s.prisma.trip.update({ where: { id: stale.id }, data: { departureAt: new Date(Date.now() - 7 * 3_600_000) } });

      expect(await s.jobs.closeStaleTrips()).toBeGreaterThanOrEqual(1);
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: stale.id } })).status).toBe('CANCELLED');
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: fresh.id } })).status).toBe('SCHEDULED');
      const booking = await s.prisma.booking.findUniqueOrThrow({ where: { id: b.id } });
      expect(booking.status).toBe('CANCELLED');
      expect(booking.cancelledBy).toBe('SYSTEM');
    });
  });

  describe('rappels', () => {
    it('envoie un rappel unique au conducteur et au passager environ une heure avant le départ', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver, 2, 1); // départ dans ~1 h
      const b = await s.bookings.create(pax.id, { tripId: trip.id }, minutes(trip.departureAt, -120));
      await s.bookings.accept(driver.id, b.id);
      const now = minutes(trip.departureAt, -50);
      await s.jobs.sendReminders(now);
      await s.jobs.sendReminders(now); // rejouée
      expect(await queued(pax.id, 'TRIP_REMINDER')).toBe(1);
      expect(await queued(driver.id, 'TRIP_REMINDER')).toBe(1);
    });
  });

  describe('déroulement du trajet', () => {
    it('démarrer expire les demandes en attente ; terminer ouvre les évaluations (sauf passager absent)', async () => {
      const driver = await fx.user({ driver: true });
      const [p1, p2, p3] = [await fx.user(), await fx.user(), await fx.user()];
      const trip = await fx.trip(driver, 3);
      const [b1, b2, b3] = await Promise.all([p1, p2, p3].map((p) => s.bookings.create(p.id, { tripId: trip.id })));
      await s.bookings.accept(driver.id, b1.id);
      await s.bookings.accept(driver.id, b2.id);
      const dep = trip.departureAt;

      await expect(s.bookings.startTrip(driver.id, trip.id, minutes(dep, -60))).rejects.toThrow('Trop tôt');
      await expect(s.bookings.startTrip(p1.id, trip.id, dep)).rejects.toBeInstanceOf(NotFoundException);
      await s.bookings.startTrip(driver.id, trip.id, minutes(dep, -10));
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: b3.id } })).status).toBe('EXPIRED');
      await expect(s.bookings.cancel(p1.id, b1.id)).rejects.toThrow('commencé');
      expect(await queued(p1.id, 'TRIP_STARTED')).toBe(1);

      await s.bookings.markNoShow(driver.id, b2.id, dep);
      const done = await s.bookings.completeTrip(driver.id, trip.id, minutes(dep, 40));
      expect(done.passengers).toBe(1);
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: b1.id } })).completedAt).not.toBeNull();
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: b2.id } })).completedAt).toBeNull();
      expect(await queued(p1.id, 'REVIEW_REQUEST')).toBe(1);
      expect(await queued(p2.id, 'REVIEW_REQUEST')).toBe(0);
      await expect(s.bookings.completeTrip(driver.id, trip.id)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('évaluations et réputation', () => {
    async function completedBooking() {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, b.id);
      await s.bookings.startTrip(driver.id, trip.id, minutes(trip.departureAt, -5));
      await s.bookings.completeTrip(driver.id, trip.id, minutes(trip.departureAt, 30));
      return { driver, pax, trip, booking: b, doneAt: minutes(trip.departureAt, 30) };
    }

    it("refuse l'évaluation avant la fin du trajet ou par un tiers", async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const stranger = await fx.user();
      const trip = await fx.trip(driver);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, b.id);
      await expect(s.reviews.create(pax.id, b.id, { rating: 5 })).rejects.toThrow('pas terminé');
      await expect(s.reviews.create(stranger.id, b.id, { rating: 5 })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('une évaluation par participant, dans le délai, avec les bons critères', async () => {
      const { driver, pax, booking, doneAt } = await completedBooking();
      await s.reviews.create(pax.id, booking.id, { rating: 4, punctuality: 5, driving: 4, comment: 'Très bien, appelez le 0197000000' }, doneAt);
      await expect(s.reviews.create(pax.id, booking.id, { rating: 5 }, doneAt)).rejects.toThrow('déjà évalué');
      await expect(s.reviews.create(driver.id, booking.id, { rating: 5, driving: 5 }, doneAt)).rejects.toThrow('conduite');
      await s.reviews.create(driver.id, booking.id, { rating: 5, respect: 5 }, doneAt);

      const { driver: d2, pax: p2, booking: b2, doneAt: t2 } = await completedBooking();
      await expect(s.reviews.create(p2.id, b2.id, { rating: 5 }, new Date(t2.getTime() + 8 * 86_400_000))).rejects.toThrow('délai');
      void d2;
    });

    it('le commentaire est masqué (numéro) et invisible tant qu’il n’est pas modéré ; la note compte tout de suite', async () => {
      const { driver, pax, booking, doneAt } = await completedBooking();
      const admin = await fx.user();
      const r = await s.reviews.create(pax.id, booking.id, { rating: 4, comment: 'Super trajet, mon 0197000000' }, doneAt);
      const stored = await s.prisma.review.findUniqueOrThrow({ where: { id: r.id } });
      expect(stored.comment).not.toMatch(/0197000000/);

      let rep = await s.reviews.reputation(driver.id);
      expect(rep.rating).toBe(4);
      expect(rep.ratingCount).toBe(1);
      expect(rep.comments).toHaveLength(0);
      expect(rep.completedTripsAsDriver).toBe(1);

      expect((await s.reviews.pendingComments()).some((c) => c.id === r.id)).toBe(true);
      await s.reviews.moderate(admin.id, r.id, true);
      rep = await s.reviews.reputation(driver.id);
      expect(rep.comments).toHaveLength(1);

      // La personne évaluée peut contester : le commentaire retourne en modération.
      await s.reviews.report(driver.id, r.id, 'Propos injustes');
      expect((await s.reviews.reputation(driver.id)).comments).toHaveLength(0);
      await s.reviews.moderate(admin.id, r.id, false);
      expect((await s.prisma.review.findUniqueOrThrow({ where: { id: r.id } })).comment).toBeNull();
      expect((await s.reviews.reputation(driver.id)).rating).toBe(4); // la note chiffrée est conservée
    });

    it("la réputation tient compte des annulations par le conducteur", async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, b.id);
      await s.bookings.cancel(driver.id, b.id);
      expect((await s.reviews.reputation(driver.id)).driverCancellationRate).toBe(1);
    });
  });

  describe('messagerie', () => {
    async function accepted() {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await fx.trip(driver);
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      return { driver, pax, trip, booking: b };
    }

    it('échange entre participants uniquement, numéros masqués, messages prédéfinis acceptés', async () => {
      const { driver, pax, booking } = await accepted();
      const stranger = await fx.user();

      const sent = await s.messaging.send(pax.id, booking.id, { body: '  Bonjour,   mon numéro: +229 01 97 00 00 00  ' });
      expect(sent.message.body).toBe('Bonjour, mon numéro: ••••••••');
      expect(sent.recipientId).toBe(driver.id);
      await s.messaging.send(driver.id, booking.id, { predefinedKey: 'ARRIVED' });

      await expect(s.messaging.send(stranger.id, booking.id, { body: 'salut' })).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.messaging.list(stranger.id, booking.id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.messaging.send(pax.id, booking.id, { predefinedKey: 'N_IMPORTE_QUOI' })).rejects.toThrow('inconnu');
      await expect(s.messaging.send(pax.id, booking.id, { body: '   ' })).rejects.toThrow('vide');

      const history = await s.messaging.list(driver.id, booking.id);
      expect(history.map((m) => m.body)).toEqual(['Bonjour, mon numéro: ••••••••', 'Je suis arrivé(e) au point de rendez-vous.']);
      expect(history.every((m) => !('flagged' in m))).toBe(true);
    });

    it('la messagerie est fermée si la demande est refusée ou annulée, ou si un blocage existe', async () => {
      const a = await accepted();
      await s.bookings.reject(a.driver.id, a.booking.id);
      await expect(s.messaging.send(a.pax.id, a.booking.id, { body: 'salut' })).rejects.toThrow('fermée');
      expect((await s.messaging.list(a.pax.id, a.booking.id)).length).toBe(0); // l'historique reste lisible

      const b = await accepted();
      await s.prisma.block.create({ data: { blockerId: b.pax.id, blockedId: b.driver.id } });
      await expect(s.messaging.send(b.driver.id, b.booking.id, { body: 'salut' })).rejects.toBeInstanceOf(ForbiddenException);
    });

    it('limite le débit et signale un message reçu', async () => {
      const { driver, pax, booking } = await accepted();
      for (let i = 0; i < 20; i++) await s.messaging.send(pax.id, booking.id, { body: `m${i}` });
      await expect(s.messaging.send(pax.id, booking.id, { body: 'trop' })).rejects.toMatchObject({ status: 429 });

      const msg = await s.prisma.message.findFirstOrThrow({ where: { bookingId: booking.id } });
      await expect(s.messaging.report(pax.id, msg.id, 'abus')).rejects.toThrow('propre message');
      await s.messaging.report(driver.id, msg.id, 'abus');
      await s.messaging.report(driver.id, msg.id, 'abus'); // rejoué : un seul signalement
      expect(await s.prisma.report.count({ where: { messageId: msg.id } })).toBe(1);
      expect((await s.prisma.message.findUniqueOrThrow({ where: { id: msg.id } })).flagged).toBe(true);
    });

    it('au plus une notification par tranche de 2 minutes et par conversation', async () => {
      const { driver, pax, booking } = await accepted();
      await s.messaging.send(pax.id, booking.id, { body: 'un' });
      await s.messaging.send(pax.id, booking.id, { body: 'deux' });
      await s.messaging.send(pax.id, booking.id, { body: 'trois' });
      expect(await queued(driver.id, 'NEW_MESSAGE')).toBe(1);
    });
  });

  describe('envoi des notifications', () => {
    it('envoie en push avec le texte français, marque envoyé, et ne renvoie rien au second passage', async () => {
      const u = await fx.user({ token: true });
      s.pushed.length = 0;
      await s.notifications.enqueue(u.id, 'BOOKING_ACCEPTED', {}, `t-${u.id}`);
      await drain();
      const mine = s.pushed.filter((p) => p.tokens.includes(`tok-${u.id}`));
      expect(mine).toHaveLength(1);
      expect(mine[0].title).toBe('Réservation acceptée');
      expect((await s.prisma.notification.findFirstOrThrow({ where: { userId: u.id, channel: 'PUSH' } })).status).toBe('SENT');
      await drain();
      expect(s.pushed.filter((p) => p.tokens.includes(`tok-${u.id}`))).toHaveLength(1);
    });

    it('deux envois simultanés ne livrent jamais deux fois la même notification', async () => {
      const u = await fx.user({ token: true });
      s.pushed.length = 0;
      await Promise.all(Array.from({ length: 6 }, (_, i) => s.notifications.enqueue(u.id, 'NEW_MESSAGE', { preview: `m${i}` }, `c-${u.id}-${i}`)));
      await Promise.all([drain(), drain(), drain()]);
      expect(s.pushed.filter((p) => p.tokens.includes(`tok-${u.id}`))).toHaveLength(6);
    });

    it("une panne d'envoi laisse la notification en file avec un délai avant la prochaine tentative", async () => {
      const u = await fx.user({ token: true });
      await s.notifications.enqueue(u.id, 'NEW_MESSAGE', { preview: 'x' }, `fail-${u.id}`);
      s.control.failPush = true;
      try {
        await drain();
      } finally {
        s.control.failPush = false;
      }
      const row = await s.prisma.notification.findFirstOrThrow({ where: { userId: u.id, channel: 'PUSH' } });
      expect(row.status).toBe('QUEUED');
      expect(row.attempts).toBe(1);
      expect(row.lockedUntil!.getTime()).toBeGreaterThan(Date.now());

      s.pushed.length = 0;
      await drain(); // le délai n'est pas écoulé : aucune nouvelle tentative
      expect(s.pushed.filter((p) => p.tokens.includes(`tok-${u.id}`))).toHaveLength(0);

      await s.prisma.notification.update({ where: { id: row.id }, data: { lockedUntil: new Date(Date.now() - 1000) } });
      await drain(); // délai écoulé : l'envoi aboutit
      expect(s.pushed.filter((p) => p.tokens.includes(`tok-${u.id}`))).toHaveLength(1);
      expect((await s.prisma.notification.findUniqueOrThrow({ where: { id: row.id } })).status).toBe('SENT');
    });

    it('bascule en SMS pour un événement critique sans appareil, mais pas pour un événement ordinaire', async () => {
      const noDevice = await fx.user();
      s.texts.length = 0;
      await s.notifications.enqueue(noDevice.id, 'BOOKING_ACCEPTED', {}, `crit-${noDevice.id}`);
      await s.notifications.enqueue(noDevice.id, 'NEW_MESSAGE', { preview: 'x' }, `ord-${noDevice.id}`);
      await drain();
      await drain(); // le SMS de secours est mis en file puis envoyé
      const phone = (await s.prisma.user.findUniqueOrThrow({ where: { id: noDevice.id } })).phone;
      const sms = s.texts.filter((t) => t.phone === phone);
      expect(sms).toHaveLength(1);
      expect(sms[0].message).toContain('Réservation acceptée');
      expect(s.texts.some((t) => t.message.includes('Nouveau message'))).toBe(false);
    });

    it("respecte l'opposition aux SMS (pas de secours si désactivé)", async () => {
      const u = await fx.user({ sms: false });
      s.texts.length = 0;
      await s.notifications.enqueue(u.id, 'TRIP_CANCELLED', {}, `nosms-${u.id}`);
      await drain();
      await drain();
      expect(s.texts).toHaveLength(0);
    });
  });

  describe('alertes de recherche', () => {
    it('prévient une seule fois quand un trajet compatible apparaît', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const departAt = new Date(Date.now() + 26 * 3_600_000); // horaire propre à ce test : aucun autre trajet n'y correspond
      await s.prisma.savedSearch.create({
        data: {
          userId: pax.id,
          criteria: { origin: { lat: 6.3735, lng: 2.3955 }, destination: PORTO_NOVO, departAt: departAt.toISOString() },
        },
      });
      await s.alerts.run(); // aucun trajet pour l'instant
      expect(await queued(pax.id, 'ALERT_TRIP_AVAILABLE')).toBe(0);

      await s.trips.create(driver.id, {
        originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
        departureAt: departAt, seats: 2, vehicleId: driver.vehicleId, preexistingDeclared: true,
      });
      await s.alerts.run();
      expect(await queued(pax.id, 'ALERT_TRIP_AVAILABLE')).toBe(1);
      await s.alerts.run(); // l'alerte est désactivée après notification : pas de doublon
      expect(await queued(pax.id, 'ALERT_TRIP_AVAILABLE')).toBe(1);
      expect((await s.prisma.savedSearch.findFirstOrThrow({ where: { userId: pax.id } })).active).toBe(false);
    });
  });
});
