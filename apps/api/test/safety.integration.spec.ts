/** Sécurité des utilisateurs : signalements, blocages, urgence, partage de trajet, détection d'abus (PostGIS réel). */
import { BadRequestException, ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { createHash } from 'crypto';
import { Fixture, buildServices } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Sécurité utilisateur (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const minutes = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await s.prisma.setting.deleteMany({ where: { key: { in: ['abuse', 'emergency.numbers'] } } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  async function accepted() {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const trip = await fx.trip(driver, 3);
    const booking = await s.bookings.create(pax.id, { tripId: trip.id });
    await s.bookings.accept(driver.id, booking.id);
    return { driver, pax, trip, booking };
  }

  describe('signalements', () => {
    it('déduit la personne signalée depuis la réservation, et lie le trajet', async () => {
      const { driver, pax, trip, booking } = await accepted();
      const r = await s.reports.create(pax.id, { reason: 'DANGEROUS_DRIVING', bookingId: booking.id, details: 'Conduite dangereuse' });
      const row = await s.prisma.report.findUniqueOrThrow({ where: { id: r.id } });
      expect(row).toMatchObject({ authorId: pax.id, targetId: driver.id, tripId: trip.id, bookingId: booking.id, status: 'OPEN' });
      // Le conducteur peut aussi signaler son passager
      const back = await s.reports.create(driver.id, { reason: 'NO_SHOW', bookingId: booking.id });
      expect((await s.prisma.report.findUniqueOrThrow({ where: { id: back.id } })).targetId).toBe(pax.id);
    });

    it('refuse : cible absente, auto-signalement, réservation ou trajet étrangers', async () => {
      const { driver, booking, trip } = await accepted();
      const stranger = await fx.user();
      await expect(s.reports.create(stranger.id, { reason: 'OTHER' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.reports.create(stranger.id, { reason: 'OTHER', targetId: stranger.id })).rejects.toThrow('vous-même');
      await expect(s.reports.create(stranger.id, { reason: 'OTHER', bookingId: booking.id })).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.reports.create(stranger.id, { reason: 'OTHER', tripId: trip.id })).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.reports.create(driver.id, { reason: 'OTHER', targetId: driver.id })).rejects.toThrow('vous-même');
    });

    it('limite à 10 signalements par jour', async () => {
      const a = await fx.user();
      const b = await fx.user();
      for (let i = 0; i < 10; i++) await s.reports.create(a.id, { reason: 'OTHER', targetId: b.id });
      await expect(s.reports.create(a.id, { reason: 'OTHER', targetId: b.id })).rejects.toMatchObject({ status: 429 });
    });
  });

  describe('blocage', () => {
    it('annule les réservations à venir entre les deux personnes, libère la place et reste discret', async () => {
      const { driver, pax, trip, booking } = await accepted();
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(2);

      const res = await s.blocks.block(pax.id, driver.id);
      expect(res.cancelledBookings).toBe(1);
      const b = await s.prisma.booking.findUniqueOrThrow({ where: { id: booking.id } });
      expect(b).toMatchObject({ status: 'CANCELLED', cancelledBy: 'SYSTEM' });
      expect((await s.prisma.trip.findUniqueOrThrow({ where: { id: trip.id } })).seatsAvailable).toBe(3);

      // Le conducteur bloqué reçoit une annulation neutre, sans mention du blocage
      const n = await s.prisma.notification.findFirstOrThrow({ where: { userId: driver.id, type: 'BOOKING_CANCELLED', channel: 'PUSH' } });
      expect(JSON.stringify(n.payload)).toContain('SYSTEM');
      expect(JSON.stringify(n.payload)).not.toMatch(/block/i);
      // Le passager qui bloque n'est pas notifié de sa propre action
      expect(await s.prisma.notification.count({ where: { userId: pax.id, type: 'BOOKING_CANCELLED' } })).toBe(0);

      // Il ne peut plus lui écrire ni réserver chez lui
      await expect(s.messaging.send(driver.id, booking.id, { body: 'salut' })).rejects.toThrow();
      await expect(s.bookings.create(pax.id, { tripId: trip.id })).rejects.toBeInstanceOf(NotFoundException);
    });

    it("est idempotent, refuse l'auto-blocage, et se lève", async () => {
      const a = await fx.user();
      const b = await fx.user();
      await expect(s.blocks.block(a.id, a.id)).rejects.toBeInstanceOf(BadRequestException);
      await s.blocks.block(a.id, b.id);
      await s.blocks.block(a.id, b.id);
      expect(await s.prisma.block.count({ where: { blockerId: a.id, blockedId: b.id } })).toBe(1);
      expect((await s.blocks.list(a.id))[0].blockedId).toBe(b.id);
      await s.blocks.unblock(a.id, b.id);
      expect(await s.prisma.block.count({ where: { blockerId: a.id } })).toBe(0);
    });
  });

  describe('urgence', () => {
    it("enregistre l'événement avec la position, prévient l'équipe, et ne promet pas d'intervention", async () => {
      const staff = await fx.admin('SUPPORT');
      const finance = await fx.admin('FINANCE');
      const { pax, trip } = await accepted();

      const r = await s.emergency.trigger(pax.id, { lat: 6.41, lng: 2.45, tripId: trip.id, note: 'Je ne me sens pas en sécurité' });
      const rows = await s.prisma.$queryRaw<{ lat: number; lng: number; handled: boolean }[]>`SELECT ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lng, handled FROM "EmergencyEvent" WHERE id = ${r.eventId}`;
      expect(rows[0].lat).toBeCloseTo(6.41, 5);
      expect(rows[0].handled).toBe(false);
      expect(r.numbers.length).toBeGreaterThanOrEqual(3);
      expect(r.message).toContain('appelez vous-même');

      expect(await s.prisma.notification.count({ where: { userId: staff.id, type: 'EMERGENCY_ALERT', channel: 'PUSH' } })).toBe(1);
      expect(await s.prisma.notification.count({ where: { userId: finance.id, type: 'EMERGENCY_ALERT' } })).toBe(0); // pas d'astreinte finance
      expect(await s.prisma.auditLog.count({ where: { actorId: pax.id, action: 'EMERGENCY_TRIGGERED' } })).toBe(1);

      // Double appui : même événement, pas de nouvelle alerte
      const again = await s.emergency.trigger(pax.id, { lat: 6.41, lng: 2.45, tripId: trip.id });
      expect(again.eventId).toBe(r.eventId);
      expect(await s.prisma.notification.count({ where: { userId: staff.id, type: 'EMERGENCY_ALERT', channel: 'PUSH' } })).toBe(1);
    });

    it('accepte une alerte sans position (GPS indisponible) et ne fabrique aucune coordonnée', async () => {
      const u = await fx.user();
      const r = await s.emergency.trigger(u.id, { note: 'Position indisponible' });
      const rows = await s.prisma.$queryRaw<{ lat: number | null; lng: number | null }[]>`SELECT ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lng FROM "EmergencyEvent" WHERE id = ${r.eventId}`;
      expect(rows[0]).toEqual({ lat: null, lng: null });
      const list = (await s.adminModeration.listEmergencies(false)) as { id: string; lat: number | null }[];
      expect(list.find((e) => e.id === r.eventId)?.lat).toBeNull();
    });

    it("refuse un trajet auquel l'utilisateur ne participe pas", async () => {
      const { trip } = await accepted();
      const stranger = await fx.user();
      await expect(s.emergency.trigger(stranger.id, { lat: 6.4, lng: 2.4, tripId: trip.id })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('utilise les numéros configurés par l’administration', async () => {
      const u = await fx.user();
      await s.settings.set('emergency.numbers', [{ label: 'Test', number: '999' }]);
      try {
        expect((await s.emergency.trigger(u.id, { lat: 6.4, lng: 2.4 })).numbers).toEqual([{ label: 'Test', number: '999' }]);
      } finally {
        await s.prisma.setting.deleteMany({ where: { key: 'emergency.numbers' } });
      }
    });
  });

  describe('partage de trajet', () => {
    it('crée un lien dont seule l’empreinte est stockée, lisible sans compte, avec position pendant le trajet seulement', async () => {
      const { driver, trip } = await accepted();
      const link = await s.shares.create(driver.id, trip.id, 'Maman');
      const token = link.url.split('/').pop()!;
      expect(token.length).toBeGreaterThanOrEqual(32);

      const stored = await s.prisma.tripShare.findUniqueOrThrow({ where: { id: link.id } });
      expect(stored.tokenHash).toBe(createHash('sha256').update(token).digest('hex'));
      expect(JSON.stringify(stored)).not.toContain(token);

      // Avant le départ : statut sans position
      let view = await s.shares.view(token);
      expect(view).toMatchObject({ status: 'SCHEDULED', originLabel: 'Cotonou', position: null });
      expect(view.vehicle.plate).toBeDefined();
      expect(JSON.stringify(view)).not.toMatch(/phone|passenger/i);

      // Position refusée tant que le trajet n'est pas en cours, et à un tiers
      await expect(s.shares.updatePosition(driver.id, trip.id, 6.4, 2.5)).rejects.toBeInstanceOf(ConflictException);
      await s.bookings.startTrip(driver.id, trip.id, minutes(trip.departureAt, -5));
      const stranger = await fx.user();
      await expect(s.shares.updatePosition(stranger.id, trip.id, 6.4, 2.5)).rejects.toBeInstanceOf(NotFoundException);
      await s.shares.updatePosition(driver.id, trip.id, 6.41, 2.51);
      await s.shares.updatePosition(driver.id, trip.id, 6.42, 2.52); // remplace la précédente
      expect(await s.prisma.tripLocation.count({ where: { tripId: trip.id } })).toBe(1);

      view = await s.shares.view(token);
      expect(view.status).toBe('IN_PROGRESS');
      expect(view.position!.lat).toBeCloseTo(6.42, 5);

      // Après la fin : plus de position, même avec un lien encore valide
      await s.bookings.completeTrip(driver.id, trip.id);
      expect((await s.shares.view(token)).position).toBeNull();
    });

    it('un lien révoqué, expiré ou inconnu donne la même réponse 404', async () => {
      const { driver, trip } = await accepted();
      const link = await s.shares.create(driver.id, trip.id);
      const token = link.url.split('/').pop()!;
      await s.shares.revoke(driver.id, trip.id, link.id);
      await expect(s.shares.view(token)).rejects.toBeInstanceOf(NotFoundException);

      const second = await s.shares.create(driver.id, trip.id);
      await s.prisma.tripShare.update({ where: { id: second.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
      await expect(s.shares.view(second.url.split('/').pop()!)).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.shares.view('jeton-inconnu-' + 'x'.repeat(30))).rejects.toBeInstanceOf(NotFoundException);
    });

    it('limite les liens actifs, et réserve la création aux participants du trajet', async () => {
      const { driver, pax, trip } = await accepted();
      const stranger = await fx.user();
      await expect(s.shares.create(stranger.id, trip.id)).rejects.toBeInstanceOf(NotFoundException);
      await s.shares.create(pax.id, trip.id); // un passager accepté peut partager
      for (let i = 0; i < 5; i++) await s.shares.create(driver.id, trip.id);
      await expect(s.shares.create(driver.id, trip.id)).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect((await s.shares.list(driver.id, trip.id)).length).toBe(5);
    });

    it('refuse de partager un trajet terminé ou annulé', async () => {
      const { driver, trip } = await accepted();
      await s.trips.cancel(driver.id, trip.id);
      await expect(s.shares.create(driver.id, trip.id)).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe("détection d'abus", () => {
    it('signale un volume de passagers anormal, sans doublon à la relance, sans sanction automatique', async () => {
      await s.settings.set('abuse', { passengersPerDay: 1 });
      const driver = await fx.user({ driver: true });
      const trip = await fx.trip(driver, 3);
      const [a, b] = [await fx.user(), await fx.user()];
      for (const p of [a, b]) {
        const bk = await s.bookings.create(p.id, { tripId: trip.id });
        await s.bookings.accept(driver.id, bk.id);
      }
      await s.abuse.run();
      await s.abuse.run();
      const flags = await s.prisma.abuseFlag.findMany({ where: { userId: driver.id } });
      expect(flags).toHaveLength(1);
      expect(flags[0]).toMatchObject({ kind: 'HIGH_PASSENGER_VOLUME', status: 'OPEN' });
      expect(flags[0].details).toMatchObject({ passengers24h: 2, threshold: 1 });
      // Aucune sanction : le compte reste actif
      expect((await s.prisma.driver.findUniqueOrThrow({ where: { userId: driver.id } })).suspended).toBe(false);
      await s.prisma.setting.deleteMany({ where: { key: 'abuse' } });
    });

    it('signale un conducteur visé par plusieurs personnes distinctes', async () => {
      const driver = await fx.user({ driver: true });
      for (let i = 0; i < 3; i++) {
        const reporter = await fx.user();
        await s.reports.create(reporter.id, { reason: 'SAFETY', targetId: driver.id });
      }
      await s.abuse.run();
      expect((await s.prisma.abuseFlag.findMany({ where: { userId: driver.id } })).map((f) => f.kind)).toEqual(['MULTIPLE_REPORTS']);
    });
  });
});
