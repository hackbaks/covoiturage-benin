/**
 * Revue de sécurité H1 : le gel automatique des fonds par un signalement n'est permis que pour un trajet commencé ou terminé
 * (réservation acceptée), avec des plafonds par auteur et par conducteur ; au-delà, demande de gel validée par l'équipe.
 * M1, M2, L5, L8 (clôture) : confidentialité de la liste, personne visée cohérente, plafonds de messages, clôture avant remboursement.
 */
import { BadRequestException, ConflictException, ForbiddenException, HttpException } from '@nestjs/common';
import { AuthUser } from '../src/auth/jwt-auth.guard';
import { Fixture, buildServices } from './helpers';
import { paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
type Person = { id: string; vehicleId?: string };
type Driver = { id: string; vehicleId: string };

run('Incidents : gel des fonds borné et validation par l’équipe (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  const touched: string[] = [];

  beforeAll(async () => {
    await s.prisma.$connect();
  });
  afterAll(async () => {
    for (const key of touched) await s.prisma.setting.deleteMany({ where: { key } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  async function setting(key: string, value: unknown) {
    touched.push(key);
    await s.settings.set(key, value);
  }
  async function as(userId: string): Promise<AuthUser> {
    const session = await s.prisma.authSession.create({ data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000) } });
    return { id: userId, sessionId: session.id };
  }

  const base = { severity: 'MEDIUM' as const, description: 'Le paiement ne correspond pas à ce qui était convenu.' };

  /** Réservation payée et acceptée ; avec `start`, le trajet est commencé (condition du gel automatique). */
  async function booked(opts: { start?: boolean; pax?: Person; driver?: Driver; trip?: Awaited<ReturnType<typeof fx.trip>> } = {}) {
    const driver = opts.driver ?? (await fx.user({ driver: true }));
    const trip = opts.trip ?? (await fx.trip(driver, 3, 3, 2000));
    const { pax, booking } = await k.book(trip.id, 1, opts.pax);
    await k.pay(pax, booking.id);
    await s.bookings.accept(driver.id, booking.id);
    if (opts.start) await s.bookings.startTrip(driver.id, trip.id, k.minutes(trip.departureAt, -10));
    return { driver, trip, pax, booking, payment: await k.payment(booking.id) };
  }
  const pay = (id: string) => s.prisma.payment.findUniqueOrThrow({ where: { id }, include: { payout: true } });

  describe('conditions du gel automatique', () => {
    it('un trajet pas encore commencé : le dossier est créé SANS gel, marqué « demande de gel », les fonds restent en séquestre', async () => {
      const { pax, booking, payment } = await booked();
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      expect(res).toMatchObject({ paymentFrozen: false, paymentFreezeRequested: true });
      expect(await pay(payment.id)).toMatchObject({ status: 'HELD' });
      expect(await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } })).toMatchObject({ paymentFrozen: false, paymentFreezeRequested: true, autoFrozenAt: null });
    });

    it('un trajet en cours : gel automatique, sans demande', async () => {
      const { pax, booking, payment } = await booked({ start: true });
      const res = await s.incidents.create(pax.id, { ...base, category: 'BOOKING_DISPUTE', bookingId: booking.id });
      expect(res).toMatchObject({ paymentFrozen: true, paymentFreezeRequested: false });
      expect(await pay(payment.id)).toMatchObject({ status: 'DISPUTED' });
      expect((await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } })).autoFrozenAt).not.toBeNull();
    });

    it('une réservation non acceptée ne peut pas déclencher de gel', async () => {
      const driver = await fx.user({ driver: true });
      const trip = await fx.trip(driver, 3, 3, 2000);
      const { pax, booking } = await k.book(trip.id);
      await k.pay(pax, booking.id); // PENDING : fonds en séquestre, demande non acceptée
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      expect(res).toMatchObject({ paymentFrozen: false, paymentFreezeRequested: true });
    });
  });

  describe('plafonds', () => {
    it('plafond par auteur : au-delà de 2 gels ouverts, le dossier est créé sans gel', async () => {
      const pax = await fx.user();
      const frozen: boolean[] = [];
      for (let i = 0; i < 3; i++) {
        const { booking } = await booked({ start: true, pax });
        frozen.push((await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id })).paymentFrozen);
      }
      expect(frozen).toEqual([true, true, false]);
    });

    it('le plafond par auteur se règle par paramètre', async () => {
      await setting('safety.freeze.maxOpenPerAuthor', 1);
      const pax = await fx.user();
      const a = await booked({ start: true, pax });
      const b = await booked({ start: true, pax });
      expect((await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: a.booking.id })).paymentFrozen).toBe(true);
      expect((await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: b.booking.id })).paymentFreezeRequested).toBe(true);
    });

    it('plafond par conducteur sur 30 jours, et alerte de l’équipe dès que le seuil est atteint', async () => {
      await setting('safety.freeze.maxPerDriver30d', 2);
      await setting('safety.freeze.driverAlertAt', 2);
      const staff = await fx.admin('MODERATION');
      const driver = await fx.user({ driver: true });
      const trip = await fx.trip(driver, 3, 3, 2000);
      const first = await booked({ driver, trip });
      const second = await booked({ driver, trip });
      const third = await booked({ driver, trip });
      await s.bookings.startTrip(driver.id, trip.id, k.minutes(trip.departureAt, -10));
      const alerts = () => s.prisma.notification.count({ where: { userId: staff.id, type: 'FREEZE_PATTERN_ALERT', channel: 'PUSH' } });

      expect((await s.incidents.create(first.pax.id, { ...base, category: 'PAYMENT', bookingId: first.booking.id })).paymentFrozen).toBe(true);
      expect(await alerts()).toBe(0);
      expect((await s.incidents.create(second.pax.id, { ...base, category: 'PAYMENT', bookingId: second.booking.id })).paymentFrozen).toBe(true);
      expect(await alerts()).toBe(1);
      const over = await s.incidents.create(third.pax.id, { ...base, category: 'PAYMENT', bookingId: third.booking.id });
      expect(over).toMatchObject({ paymentFrozen: false, paymentFreezeRequested: true });
      expect(await pay(third.payment.id)).toMatchObject({ status: 'HELD' });
    });
  });

  describe('validation par l’équipe', () => {
    it('la finance gèle les fonds d’une demande ; un autre rôle ne le peut pas ; la demande disparaît', async () => {
      const { pax, booking, payment } = await booked();
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      const support = await as((await fx.admin('SUPPORT')).id);
      const finance = await as((await fx.admin('FINANCE')).id);

      await expect(s.incidentsAdmin.update(support, res.id, { action: 'FREEZE', note: 'Preuves reçues' })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(s.incidentsAdmin.update(finance, res.id, { action: 'FREEZE' })).rejects.toBeInstanceOf(BadRequestException);
      const out = (await s.incidentsAdmin.update(finance, res.id, { action: 'FREEZE', note: 'Preuves reçues, gel validé' })) as any;
      expect(out.freeze).toMatchObject({ paymentStatus: 'DISPUTED' });
      expect(await pay(payment.id)).toMatchObject({ status: 'DISPUTED' });
      expect(await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } })).toMatchObject({ paymentFrozen: true, paymentFreezeRequested: false });
    });

    it('la demande de gel est visible dans la liste et le détail pour l’équipe', async () => {
      const { pax, booking } = await booked();
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      const finance = await as((await fx.admin('FINANCE')).id);
      const list = await s.incidents.list(finance, { take: 100 });
      expect(list.items.find((i) => i.id === res.id)).toMatchObject({ paymentFreezeRequested: true });
      expect(await s.incidents.get(finance, res.id)).toMatchObject({ paymentFreezeRequested: true });
    });
  });

  describe('M1 : liste des incidents', () => {
    it('un agent VERIFICATION (hors des rôles de traitement) ne voit que ses propres signalements', async () => {
      const { pax, booking } = await booked();
      const res = await s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', bookingId: booking.id });
      const verification = await as((await fx.admin('VERIFICATION')).id);
      const list = await s.incidents.list(verification, { take: 100 });
      expect(list.items.map((i) => i.id)).not.toContain(res.id);
      expect(list.items.every((i) => !('authorFirstName' in i))).toBe(true);
    });
  });

  describe('M2 : personne visée', () => {
    it('refuse une personne visée qui n’est pas la contrepartie de la réservation (réponse uniforme)', async () => {
      const { pax, booking } = await booked();
      const other = await fx.user();
      const unknown = '00000000-0000-4000-8000-0000000000aa';
      const call = (targetId: string) => s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', bookingId: booking.id, targetId }).catch((e: HttpException) => e);
      const known = await call(other.id);
      const missing = await call(unknown);
      expect(known).toBeInstanceOf(BadRequestException);
      expect(missing).toBeInstanceOf(BadRequestException);
      expect((known as HttpException).message).toBe((missing as HttpException).message);
    });

    it('accepte la contrepartie explicitement indiquée', async () => {
      const { pax, driver, booking } = await booked();
      const res = await s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', bookingId: booking.id, targetId: driver.id });
      expect((await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } })).targetId).toBe(driver.id);
    });

    it('une personne seule exige une réservation en commun, sans distinguer inconnue et étrangère', async () => {
      const { pax, driver } = await booked();
      const stranger = await fx.user();
      const call = (targetId: string) => s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', targetId }).catch((e: HttpException) => e);
      const a = await call(stranger.id);
      const b = await call('00000000-0000-4000-8000-0000000000bb');
      expect(a).toBeInstanceOf(BadRequestException);
      expect((a as HttpException).message).toBe((b as HttpException).message);
      const ok = await s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', targetId: driver.id });
      expect(ok.id).toBeTruthy();
    });

    it('un conducteur ne peut viser qu’un passager de son trajet', async () => {
      const { pax, driver, trip } = await booked();
      const stranger = await fx.user();
      await expect(s.incidents.create(driver.id, { ...base, category: 'BEHAVIOR', tripId: trip.id, targetId: stranger.id })).rejects.toBeInstanceOf(BadRequestException);
      const ok = await s.incidents.create(driver.id, { ...base, category: 'BEHAVIOR', tripId: trip.id, targetId: pax.id });
      expect((await s.prisma.report.findUniqueOrThrow({ where: { id: ok.id } })).targetId).toBe(pax.id);
    });
  });

  describe('L5 : échanges sur un dossier', () => {
    it('plafonne les messages d’un auteur par dossier', async () => {
      await setting('limits.incidentMessagesPerReport', 3);
      const { pax, booking } = await booked();
      const res = await s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', bookingId: booking.id });
      const viewer = await as(pax.id);
      for (let i = 0; i < 3; i++) await s.incidents.addMessage(viewer, res.id, `Précision numéro ${i}`);
      await expect(s.incidents.addMessage(viewer, res.id, 'Une de trop')).rejects.toMatchObject({ status: 429 });
      await setting('limits.incidentMessagesPerReport', 50);
    });

    it('regroupe les notifications à l’équipe : une par tranche de temps et par dossier', async () => {
      const { pax, booking } = await booked();
      const staff = await fx.admin('MODERATION');
      const res = await s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', bookingId: booking.id });
      const viewer = await as(pax.id);
      const before = await s.prisma.notification.count({ where: { userId: staff.id, type: 'INCIDENT_MESSAGE', channel: 'PUSH' } });
      for (let i = 0; i < 4; i++) await s.incidents.addMessage(viewer, res.id, `Précision numéro ${i}`);
      const after = await s.prisma.notification.count({ where: { userId: staff.id, type: 'INCIDENT_MESSAGE', channel: 'PUSH' } });
      expect(after - before).toBe(1);
    });
  });

  describe('L6 : alertes SOS', () => {
    it('plafonne les alertes par heure, en gardant le dédoublonnage des doubles appuis', async () => {
      await setting('limits.emergenciesPerHour', 2);
      const staff = await fx.admin('SUPPORT');
      const user = await fx.user();
      const alerts = () => s.prisma.notification.count({ where: { userId: staff.id, type: 'EMERGENCY_ALERT', channel: 'PUSH' } });
      const t0 = new Date();
      const first = await s.emergency.trigger(user.id, {}, t0);
      const double = await s.emergency.trigger(user.id, {}, new Date(t0.getTime() + 30_000));
      expect(double.eventId).toBe(first.eventId);
      expect(await alerts()).toBe(1);
      // Les alertes sont traitées entre-temps : le plafond horaire s'applique tout de même.
      await s.prisma.emergencyEvent.updateMany({ where: { userId: user.id }, data: { handled: true } });
      await s.emergency.trigger(user.id, {}, new Date(t0.getTime() + 10 * 60_000));
      await s.prisma.emergencyEvent.updateMany({ where: { userId: user.id }, data: { handled: true } });
      const capped = await s.emergency.trigger(user.id, {}, new Date(t0.getTime() + 20 * 60_000));
      expect(capped.numbers.length).toBeGreaterThan(0);
      expect(await s.prisma.emergencyEvent.count({ where: { userId: user.id } })).toBe(2);
      expect(await alerts()).toBe(2);
    });
  });

  describe('L8 : clôture avant remboursement', () => {
    it('deux administrateurs qui clôturent en même temps ne remboursent qu’une fois', async () => {
      const { pax, booking, payment } = await booked({ start: true });
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      const a = await as((await fx.admin('FINANCE')).id);
      const b = await as((await fx.admin('FINANCE')).id);
      const dto = { decision: 'Remboursement partiel décidé après examen.', outcome: 'REFUND_PARTIAL' as const, refundAmountXof: 500 };
      const results = await Promise.allSettled([s.incidentsAdmin.resolve(a, res.id, dto), s.incidentsAdmin.resolve(b, res.id, dto)]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      expect((results.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason).toBeInstanceOf(ConflictException);
      expect(await s.prisma.refund.count({ where: { paymentId: payment.id } })).toBe(1);
      expect(await pay(payment.id)).toMatchObject({ refundedXof: 500 });
    });

    it('si le mouvement d’argent échoue, le dossier n’est pas clos', async () => {
      const { pax, booking, payment } = await booked({ start: true });
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      const finance = await as((await fx.admin('FINANCE')).id);
      await expect(s.incidentsAdmin.resolve(finance, res.id, { decision: 'Remboursement trop élevé demandé.', outcome: 'REFUND_PARTIAL', refundAmountXof: 999_999 })).rejects.toBeInstanceOf(BadRequestException);
      expect(await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } })).toMatchObject({ status: 'OPEN', paymentFrozen: true, resolution: null, handledAt: null });
      expect(await pay(payment.id)).toMatchObject({ status: 'DISPUTED' });
    });
  });
});
