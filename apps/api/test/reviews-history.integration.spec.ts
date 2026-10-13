/** Évaluations réciproques, contestation, modération, modification de réservation et historique — PostGIS réel. */
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MODIFICATION_CLOSED, PAYMENT_ADJUSTMENT_REQUIRED } from '../src/bookings/booking-changes.service';
import { DeleteReviewDto } from '../src/reviews/reviews.dto';
import { Fixture, buildTripServices, completedBooking, hours, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Évaluations, modification de réservation et historique (PostGIS)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  jest.setTimeout(120_000);

  beforeAll(async () => {
    await s.prisma.$connect();
    await s.settings.set('payments.enabled', false);
  });
  afterAll(async () => {
    await s.prisma.payment.deleteMany({ where: { payerId: { in: fx.userIds } } });
    await s.prisma.setting.deleteMany({ where: { key: { in: ['reviews.windowDays', 'booking.modifyUntilHours', 'payments.enabled'] } } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const GOOD = { rating: 5, punctuality: 5, respect: 4, communication: 5, commitment: 4, tripQuality: 5 };

  describe('évaluations', () => {
    it('enregistre tous les critères, de façon réciproque, avec la réservation déduite du trajet', async () => {
      const { driver, pax, trip } = await completedBooking(s, fx);
      const fromPax = await s.reviews.createForTrip(pax.id, trip.id, { ...GOOD, driving: 5, comment: 'Très ponctuel' });
      const fromDriver = await s.reviews.createForTrip(driver.id, trip.id, { rating: 4, commitment: 3 }); // un seul passager : déduit
      const stored = await s.prisma.review.findMany({ where: { id: { in: [fromPax.id, fromDriver.id] } } });
      expect(stored.find((r) => r.authorId === pax.id)).toMatchObject({ targetId: driver.id, commitment: 4, tripQuality: 5, respect: 4, driving: 5, moderated: false });
      expect(stored.find((r) => r.authorId === driver.id)).toMatchObject({ targetId: pax.id, commitment: 3 });
    });

    it('refuse une évaluation hors fenêtre, sauf si la fenêtre configurée est plus large', async () => {
      const { pax, trip } = await completedBooking(s, fx, { agoDays: 10 });
      await expect(s.reviews.createForTrip(pax.id, trip.id, GOOD)).rejects.toThrow('délai');
      await s.settings.set('reviews.windowDays', 15);
      await expect(s.reviews.createForTrip(pax.id, trip.id, GOOD)).resolves.toBeDefined();
      await s.settings.set('reviews.windowDays', 7);
      const recent = await completedBooking(s, fx, { agoDays: 6 });
      await expect(s.reviews.createForTrip(recent.pax.id, recent.trip.id, GOOD)).resolves.toBeDefined();
    });

    it('refuse le double avis, un trajet non terminé et un non-participant', async () => {
      const { driver, pax, trip, booking } = await completedBooking(s, fx);
      await s.reviews.createForTrip(pax.id, trip.id, GOOD);
      await expect(s.reviews.createForTrip(pax.id, trip.id, GOOD)).rejects.toBeInstanceOf(ConflictException);
      await expect(s.reviews.create(pax.id, booking.id, GOOD)).rejects.toThrow('déjà évalué');

      const stranger = await fx.user();
      await expect(s.reviews.createForTrip(stranger.id, trip.id, GOOD)).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.reviews.create(stranger.id, booking.id, GOOD)).rejects.toBeInstanceOf(NotFoundException);

      const open = await makeTrip(s, driver);
      const b = await s.bookings.create(stranger.id, { tripId: open.id });
      await s.bookings.accept(driver.id, b.id);
      await expect(s.reviews.createForTrip(stranger.id, open.id, GOOD)).rejects.toThrow("pas terminé");
    });

    it('le conducteur doit préciser le passager quand il y en a plusieurs', async () => {
      const driver = await fx.user({ driver: true });
      const [p1, p2] = [await fx.user(), await fx.user()];
      const trip = await makeTrip(s, driver, { seats: 3 });
      for (const p of [p1, p2]) await s.bookings.accept(driver.id, (await s.bookings.create(p.id, { tripId: trip.id })).id);
      await s.bookings.startTrip(driver.id, trip.id, trip.departureAt);
      await s.bookings.completeTrip(driver.id, trip.id, new Date());

      await expect(s.reviews.createForTrip(driver.id, trip.id, { rating: 4 })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.reviews.createForTrip(driver.id, trip.id, { rating: 4, passengerId: p2.id })).resolves.toBeDefined();
      expect((await s.prisma.review.findFirstOrThrow({ where: { authorId: driver.id } })).targetId).toBe(p2.id);
    });

    it('liste paginée : commentaires masqués tant qu’ils ne sont pas modérés, pagination bornée', async () => {
      const driver = await fx.user({ driver: true });
      const ids: string[] = [];
      for (const comment of ['Super', 'Moyen', 'Bof']) {
        const { pax, trip } = await completedBooking(s, fx, { driver });
        ids.push((await s.reviews.createForTrip(pax.id, trip.id, { rating: 4, comment })).id);
      }
      await s.reviews.moderate((await fx.admin('MODERATION')).id, ids[0], true);
      const list = await s.reviews.listForUser(driver.id);
      expect(list.total).toBe(3);
      const byId = new Map(list.items.map((i) => [i.id, i]));
      expect(byId.get(ids[0])!.comment).toBe('Super');
      expect(byId.get(ids[1])!.comment).toBeNull();
      expect(byId.get(ids[0])).toMatchObject({ fromRole: 'PASSENGER', authorFirstName: expect.any(String) });
      expect((await s.reviews.listForUser(driver.id, 2, 0)).items).toHaveLength(2);
      expect((await s.reviews.listForUser(driver.id, 2, 2)).items).toHaveLength(1);
      expect((await s.reviews.listForUser(driver.id, 9999)).take).toBe(50);
      await expect(s.reviews.listForUser('00000000-0000-4000-8000-000000000000')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('résume la note : moyenne, nombre, répartition, critères et derniers commentaires modérés', async () => {
      const driver = await fx.user({ driver: true });
      const approved = (await fx.admin('MODERATION')).id;
      for (const [rating, comment] of [[5, 'Parfait'], [4, 'Bien'], [4, undefined], [2, 'Retard']] as const) {
        const { pax, trip } = await completedBooking(s, fx, { driver });
        const r = await s.reviews.createForTrip(pax.id, trip.id, { rating, commitment: rating, comment });
        if (comment) await s.reviews.moderate(approved, r.id, rating !== 2);
      }
      const sum = await s.reviews.summary(driver.id);
      expect(sum.count).toBe(4);
      expect(sum.average).toBeCloseTo(3.75);
      expect(sum.distribution).toEqual({ 1: 0, 2: 1, 3: 0, 4: 2, 5: 1 });
      expect(sum.criteria.commitment).toBeCloseTo(3.75);
      expect(sum.recentComments.map((c) => c.comment).sort()).toEqual(['Bien', 'Parfait']); // « Retard » refusé : supprimé
    });
  });

  describe('contestation et suppression par la modération', () => {
    it('la personne évaluée conteste une seule fois ; le dossier arrive en modération', async () => {
      const { driver, pax, trip } = await completedBooking(s, fx);
      const review = await s.reviews.createForTrip(pax.id, trip.id, { rating: 1, comment: 'Mauvais' });
      await s.prisma.review.update({ where: { id: review.id }, data: { moderated: true } });

      await expect(s.reviews.dispute(pax.id, review.id, 'Pas moi')).rejects.toBeInstanceOf(NotFoundException); // l'auteur ne conteste pas
      await expect(s.reviews.dispute(driver.id, review.id, 'Je conteste ce commentaire')).resolves.toEqual({ disputed: true });
      await expect(s.reviews.dispute(driver.id, review.id, 'Encore une fois')).rejects.toThrow('déjà été contestée');

      const row = await s.prisma.review.findUniqueOrThrow({ where: { id: review.id } });
      expect(row).toMatchObject({ disputeReason: 'Je conteste ce commentaire', moderated: false });
      expect(row.disputedAt).not.toBeNull();
      expect(await s.prisma.report.count({ where: { reason: `REVIEW:${review.id}` } })).toBe(1);
      expect((await s.reviews.pendingComments()).map((r) => r.id)).toContain(review.id);
    });

    it('deux contestations simultanées : une seule passe', async () => {
      const { driver, pax, trip } = await completedBooking(s, fx);
      const review = await s.reviews.createForTrip(pax.id, trip.id, { rating: 2 });
      const out = await Promise.allSettled([s.reviews.dispute(driver.id, review.id, 'Contestation A'), s.reviews.dispute(driver.id, review.id, 'Contestation B')]);
      expect(out.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
      expect(await s.prisma.report.count({ where: { reason: `REVIEW:${review.id}` } })).toBe(1);
    });

    it('la suppression par la modération retire la note des moyennes et laisse une trace avec le motif', async () => {
      const driver = await fx.user({ driver: true });
      const admin = await fx.admin('MODERATION');
      const first = await completedBooking(s, fx, { driver });
      const abusive = await completedBooking(s, fx, { driver });
      await s.reviews.createForTrip(first.pax.id, first.trip.id, { rating: 5 });
      const bad = await s.reviews.createForTrip(abusive.pax.id, abusive.trip.id, { rating: 1, comment: 'Injure' });
      await s.reviews.dispute(driver.id, bad.id, 'Évaluation abusive');
      expect((await s.reviews.summary(driver.id)).average).toBe(3);

      await expect(s.reviews.adminRemove(admin.id, bad.id, 'Propos injurieux')).resolves.toEqual({ deleted: true });
      const sum = await s.reviews.summary(driver.id);
      expect(sum).toMatchObject({ average: 5, count: 1 });
      expect((await s.reviews.reputation(driver.id)).rating).toBe(5);
      expect((await s.trips.detail((await makeTrip(s, driver)).id, abusive.pax.id)).driver).toMatchObject({ rating: 5, ratingCount: 1 });

      const log = await s.prisma.auditLog.findFirstOrThrow({ where: { action: 'REVIEW_DELETED', targetId: bad.id } });
      expect(log).toMatchObject({ actorId: admin.id });
      expect(log.metadata).toMatchObject({ reason: 'Propos injurieux', rating: 1 });
      expect((await s.prisma.report.findFirstOrThrow({ where: { reason: `REVIEW:${bad.id}` } })).status).toBe('RESOLVED');
      await expect(s.reviews.adminRemove(admin.id, bad.id, 'Encore')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('exige un motif pour supprimer une évaluation', async () => {
      expect(await validate(plainToInstance(DeleteReviewDto, {}))).not.toHaveLength(0);
      expect(await validate(plainToInstance(DeleteReviewDto, { reason: 'abc' }))).not.toHaveLength(0);
      expect(await validate(plainToInstance(DeleteReviewDto, { reason: 'Propos injurieux' }))).toHaveLength(0);
    });

    it('la note moyenne et le nombre apparaissent dans le profil', async () => {
      const { driver, pax, trip } = await completedBooking(s, fx);
      await s.reviews.createForTrip(pax.id, trip.id, { rating: 4 });
      const profile = await new (await import('../src/users/users.service')).UsersService(s.prisma, s.storage).me(driver.id);
      expect(profile).toMatchObject({ rating: 4, ratingCount: 1 });
    });
  });

  describe('modification du nombre de places', () => {
    const accepted = async (seatsOnTrip = 4, seats = 1) => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await makeTrip(s, driver, { seats: seatsOnTrip, fare: 1000, hours: 6 });
      const booking = await s.bookings.create(pax.id, { tripId: trip.id, seats });
      await s.bookings.accept(driver.id, booking.id);
      return { driver, pax, trip, booking };
    };
    const available = async (tripId: string) => (await s.prisma.trip.findUniqueOrThrow({ where: { id: tripId } })).seatsAvailable;

    it('augmente puis réduit les places d’une réservation acceptée en ajustant le trajet', async () => {
      const { driver, pax, trip, booking } = await accepted(4, 1);
      expect(await available(trip.id)).toBe(3);
      const up = await s.changes.changeSeats(pax.id, booking.id, 3);
      expect(up).toMatchObject({ changed: true, booking: { seats: 3 }, paymentAdjustment: { code: PAYMENT_ADJUSTMENT_REQUIRED, deltaXof: 2000, handled: false } });
      expect(await available(trip.id)).toBe(1);
      await s.changes.changeSeats(pax.id, booking.id, 1);
      expect(await available(trip.id)).toBe(3);
      expect(await s.prisma.notification.count({ where: { userId: driver.id, type: 'BOOKING_SEATS_CHANGED', channel: 'PUSH' } })).toBe(2);
      await expect(s.changes.changeSeats(pax.id, booking.id, 4)).resolves.toMatchObject({ changed: true }); // 3 libres + 1 déjà à lui
      expect(await available(trip.id)).toBe(0);
    });

    it('refuse au-delà des places libres, un statut non modifiable, un tiers, et ne fait rien si le nombre est identique', async () => {
      const { pax, trip, booking, driver } = await accepted(2, 1);
      await expect(s.changes.changeSeats(pax.id, booking.id, 3)).rejects.toThrow('Plus assez de places');
      expect(await available(trip.id)).toBe(1);
      expect((await s.changes.changeSeats(pax.id, booking.id, 1)).changed).toBe(false);
      await expect(s.changes.changeSeats(driver.id, booking.id, 2)).rejects.toBeInstanceOf(NotFoundException);
      await s.bookings.cancel(pax.id, booking.id);
      await expect(s.changes.changeSeats(pax.id, booking.id, 2)).rejects.toThrow('en attente ou acceptée');
    });

    it('une demande en attente peut changer de nombre de places sans consommer de place', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await makeTrip(s, driver, { seats: 3, hours: 6 });
      const b = await s.bookings.create(pax.id, { tripId: trip.id, seats: 1 });
      expect((await s.changes.changeSeats(pax.id, b.id, 3)).booking.seats).toBe(3);
      expect(await available(trip.id)).toBe(3);
      await s.bookings.accept(driver.id, b.id);
      expect(await available(trip.id)).toBe(0);
    });

    it('applique la limite de X heures avant le départ, configurable, avec un code explicite', async () => {
      const driver = await fx.user({ driver: true });
      const pax = await fx.user();
      const trip = await makeTrip(s, driver, { seats: 4, hours: 1.5 });
      const b = await s.bookings.create(pax.id, { tripId: trip.id });
      await s.bookings.accept(driver.id, b.id);
      const error = await s.changes.changeSeats(pax.id, b.id, 2).catch((e) => e);
      expect(error).toBeInstanceOf(ConflictException);
      expect(error.getResponse()).toMatchObject({ code: MODIFICATION_CLOSED });
      await s.settings.set('booking.modifyUntilHours', 1);
      await expect(s.changes.changeSeats(pax.id, b.id, 2)).resolves.toMatchObject({ changed: true });
      await s.settings.set('booking.modifyUntilHours', 2);
    });

    it('modifications simultanées : jamais de survente', async () => {
      const driver = await fx.user({ driver: true });
      const pax = [await fx.user(), await fx.user(), await fx.user()];
      const trip = await makeTrip(s, driver, { seats: 4, hours: 6 });
      const bookings: { id: string }[] = [];
      for (const p of pax) {
        const b = await s.bookings.create(p.id, { tripId: trip.id });
        await s.bookings.accept(driver.id, b.id);
        bookings.push(b);
      }
      expect(await available(trip.id)).toBe(1);
      // Chacun veut une place de plus alors qu'il n'en reste qu'une.
      const out = await Promise.allSettled(pax.map((p, i) => s.changes.changeSeats(p.id, bookings[i].id, 2)));
      expect(out.filter((o) => o.status === 'fulfilled')).toHaveLength(1);
      expect(await available(trip.id)).toBe(0);
      const taken = await s.prisma.booking.aggregate({ where: { tripId: trip.id, status: 'ACCEPTED' }, _sum: { seats: true } });
      expect(taken._sum.seats).toBe(4);
    });

    it('refuse un changement sur une réservation payée si aucun module de paiement n’est branché', async () => {
      const { pax, booking, trip } = await accepted(4, 1);
      await s.prisma.payment.create({
        data: {
          bookingId: booking.id, payerId: pax.id, driverId: trip.driverId, subtotalXof: 1000, commissionXof: 100, passengerPaysXof: 1000, driverNetXof: 900,
          status: 'HELD', method: 'MTN_MOMO', provider: 'stub', idempotencyKey: `k-${booking.id}`,
        },
      });
      const error = await s.changes.changeSeats(pax.id, booking.id, 2).catch((e) => e);
      expect(error.getResponse()).toMatchObject({ code: PAYMENT_ADJUSTMENT_REQUIRED, deltaXof: 1000 });
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).seats).toBe(1);

      // Un module de paiement branche onSeatsChanged : il reçoit le détail et prend l'ajustement en charge.
      const seen: unknown[] = [];
      s.changes.registerSeatsChangedHandler(async (c) => {
        seen.push(c);
        return { handled: true };
      });
      const ok = await s.changes.changeSeats(pax.id, booking.id, 2);
      expect(ok.paymentAdjustment).toMatchObject({ handled: true, deltaXof: 1000 });
      expect(seen[0]).toMatchObject({ bookingId: booking.id, fromSeats: 1, toSeats: 2, priceDeltaXof: 1000, paymentId: expect.any(String) });
    });

    it('annule le changement de places si le gestionnaire de paiement échoue', async () => {
      const { pax, booking, trip } = await accepted(4, 1);
      s.changes.registerSeatsChangedHandler(async () => {
        throw new Error('débit refusé');
      });
      const error = await s.changes.changeSeats(pax.id, booking.id, 3).catch((e) => e);
      expect(error.getResponse()).toMatchObject({ code: PAYMENT_ADJUSTMENT_REQUIRED });
      expect((await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } })).seats).toBe(1);
      expect(await available(trip.id)).toBe(3);
    });
  });

  describe('historique du passager', () => {
    it('liste, filtre et détaille les réservations avec conducteur, véhicule et avis', async () => {
      const done = await completedBooking(s, fx);
      const pax = done.pax;
      await s.reviews.createForTrip(pax.id, done.trip.id, { rating: 5, comment: 'Merci' });
      const received = await s.reviews.createForTrip(done.driver.id, done.trip.id, { rating: 4, comment: 'Ponctuel' });
      const upcoming = await makeTrip(s, done.driver, { hours: 30 });
      const b2 = await s.bookings.create(pax.id, { tripId: upcoming.id });

      const all = await s.history.history(pax.id, {});
      expect(all.total).toBe(2);
      const past = all.items.find((i) => i.id === done.booking.id)!;
      expect(past).toMatchObject({ phase: 'PAST', status: 'ACCEPTED', driver: { id: done.driver.id }, vehicle: { brand: 'Toyota' } });
      expect(past.reviewGiven).toMatchObject({ rating: 5 });
      expect(past.reviewReceived).toMatchObject({ rating: 4, comment: null }); // commentaire reçu non modéré : masqué
      await s.prisma.review.update({ where: { id: received.id }, data: { moderated: true } });
      expect((await s.history.detail(pax.id, done.booking.id)).reviewReceived?.comment).toBe('Ponctuel');
      expect(all.items.find((i) => i.id === b2.id)).toMatchObject({ phase: 'UPCOMING' });

      expect((await s.history.history(pax.id, { status: 'ACCEPTED' })).items.map((i) => i.id)).toEqual([done.booking.id]);
      expect((await s.history.history(pax.id, { from: hours(24), to: hours(48) })).items.map((i) => i.id)).toEqual([b2.id]);
      expect((await s.history.history(pax.id, { take: 1 })).items).toHaveLength(1);
      expect((await s.history.history(pax.id, { take: 500 })).take).toBe(50);
      expect((await s.history.history(done.driver.id, {})).total).toBe(0); // l'historique ne montre que ses propres réservations

      await expect(s.history.detail((await fx.user()).id, done.booking.id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.history.detail(done.driver.id, done.booking.id)).resolves.toMatchObject({ id: done.booking.id }); // le conducteur du trajet peut consulter
    });
  });
});
