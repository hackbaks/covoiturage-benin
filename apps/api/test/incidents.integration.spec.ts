/** Incidents et réclamations (spécification 13) : création, confidentialité, échanges, gel des fonds, résolution. */
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AuthUser } from '../src/auth/jwt-auth.guard';
import { Fixture, buildServices } from './helpers';
import { bootApp } from './http-kit';
import { paymentKit } from './payments.helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Incidents et réclamations (PostGIS)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const k = paymentKit(s, fx);
  let http: Awaited<ReturnType<typeof bootApp>>;

  beforeAll(async () => {
    await s.prisma.$connect();
    http = await bootApp(s);
  });
  afterAll(async () => {
    await http.app.close();
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  /** Utilisateur connecté (session récente) tel que le garde HTTP le fournit aux services. */
  async function as(userId: string): Promise<AuthUser> {
    const session = await s.prisma.authSession.create({ data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000) } });
    return { id: userId, sessionId: session.id };
  }

  async function accepted(price = 2000) {
    const ctx = await k.accepted({ price });
    return { ...ctx, payment: await k.payment(ctx.booking.id) };
  }
  const base = { severity: 'MEDIUM' as const, description: 'Le conducteur a pris un autre itinéraire sans prévenir.' };

  describe('signalement', () => {
    it('enregistre la catégorie, la gravité, déduit la personne visée et prévient l’auteur et l’équipe', async () => {
      const { pax, driver, booking, trip } = await accepted();
      const staff = await fx.admin('MODERATION');
      const res = await s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', bookingId: booking.id });
      const row = await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } });
      expect(row).toMatchObject({ authorId: pax.id, targetId: driver.id, tripId: trip.id, reason: 'BEHAVIOR', severity: 'MEDIUM', status: 'OPEN', paymentFrozen: false });
      expect(await s.prisma.notification.count({ where: { userId: pax.id, type: 'INCIDENT_RECEIVED', channel: 'PUSH' } })).toBe(1);
      expect(await s.prisma.notification.count({ where: { userId: staff.id, type: 'INCIDENT_STAFF_ALERT', channel: 'PUSH' } })).toBe(1);
      expect(await s.prisma.auditLog.count({ where: { actorId: pax.id, action: 'INCIDENT_CREATED' } })).toBe(1);
    });

    it('refuse un dossier sans objet, un étranger au trajet, une catégorie inconnue et trop de pièces jointes', async () => {
      const { booking } = await accepted();
      const stranger = await fx.user();
      await expect(s.incidents.create(stranger.id, { ...base, category: 'OTHER' })).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.incidents.create(stranger.id, { ...base, category: 'OTHER', bookingId: booking.id })).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.incidents.create(stranger.id, { ...base, category: 'XYZ', targetId: booking.id })).rejects.toThrow('Catégorie inconnue');
      const six = Array.from({ length: 6 }, (_, i) => `incidents/${stranger.id}/${i}.jpg`);
      await expect(s.incidents.create(stranger.id, { ...base, category: 'OTHER', targetId: stranger.id, attachments: six })).rejects.toThrow('pièces jointes');
    });

    it('limite le nombre d’incidents par jour', async () => {
      const { pax, booking } = await accepted();
      for (let i = 0; i < 10; i++) await s.prisma.report.create({ data: { authorId: pax.id, bookingId: booking.id, reason: 'OTHER', details: 'x' } });
      await expect(s.incidents.create(pax.id, { ...base, category: 'OTHER', bookingId: booking.id })).rejects.toThrow('Trop de signalements');
    });

    it('accepte seulement des pièces jointes déposées par l’auteur et réellement envoyées', async () => {
      const { pax, booking } = await accepted();
      const other = await fx.user();
      const up = await s.incidents.createUploadUrl(pax.id, 'image/png');
      expect(up.key).toMatch(new RegExp(`^incidents/${pax.id}/[0-9a-f-]+\\.png$`));
      await expect(s.incidents.createUploadUrl(pax.id, 'text/html')).rejects.toThrow('Format accepté');

      const dto = { ...base, category: 'GPS', bookingId: booking.id };
      await expect(s.incidents.create(pax.id, { ...dto, attachments: [up.key] })).rejects.toThrow('introuvable');
      s.files.add(up.key);
      await expect(s.incidents.create(pax.id, { ...dto, attachments: [`incidents/${other.id}/a.png`] })).rejects.toThrow('invalide');
      const ok = await s.incidents.create(pax.id, { ...dto, attachments: [up.key] });
      expect((await s.prisma.report.findUniqueOrThrow({ where: { id: ok.id } })).attachments).toEqual([up.key]);
    });
  });

  describe('confidentialité', () => {
    it('l’auteur voit son dossier avec le prénom de l’autre partie ; la personne visée ne voit que l’avancement ; un tiers rien', async () => {
      const { pax, driver, booking } = await accepted();
      const res = await s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', bookingId: booking.id });
      const author = (await s.incidents.get(await as(pax.id), res.id)) as any;
      expect(author).toMatchObject({ description: base.description, target: { firstName: expect.any(String) } });
      expect(JSON.stringify(author)).not.toMatch(/\+229|phone|lastName/);
      expect(author.target).not.toHaveProperty('id');

      const target = (await s.incidents.get(await as(driver.id), res.id)) as any;
      expect(target).toMatchObject({ id: res.id, status: 'OPEN', category: 'BEHAVIOR' });
      expect(target).not.toHaveProperty('description');
      expect(target).not.toHaveProperty('messages');
      expect(target).not.toHaveProperty('attachments');
      expect(JSON.stringify(target)).not.toContain(pax.id);

      const stranger = await fx.user();
      await expect(s.incidents.get(await as(stranger.id), res.id)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('l’équipe voit le dossier complet (prénom et initiale), jamais le téléphone, et chaque consultation est auditée', async () => {
      const { pax, booking } = await accepted();
      const staff = await fx.admin('SUPPORT');
      const res = await s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', bookingId: booking.id });
      const view = (await s.incidents.get(await as(staff.id), res.id)) as any;
      expect(view).toMatchObject({ id: res.id, description: base.description, author: { id: pax.id }, target: { firstName: expect.any(String) } });
      expect(JSON.stringify(view)).not.toMatch(/\+229/);
      expect(await s.prisma.auditLog.count({ where: { actorId: staff.id, action: 'INCIDENT_VIEWED', targetId: res.id } })).toBe(1);
    });

    it('un administrateur dont la session est trop ancienne doit se reconnecter', async () => {
      const staff = await fx.admin('SUPPORT');
      const session = await s.prisma.authSession.create({
        data: { userId: staff.id, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000), authenticatedAt: new Date(Date.now() - 48 * 3_600_000) },
      });
      await expect(s.incidents.list({ id: staff.id, sessionId: session.id }, {})).rejects.toBeInstanceOf(ForbiddenException);
    });
  });

  describe('liste et filtres', () => {
    it('un utilisateur ne voit que ses incidents ; l’équipe voit tout avec filtres, la finance seulement l’argent', async () => {
      const a = await accepted();
      const b = await accepted();
      const r1 = await s.incidents.create(a.pax.id, { ...base, category: 'BEHAVIOR', severity: 'LOW', bookingId: a.booking.id });
      const r2 = await s.incidents.create(b.pax.id, { ...base, category: 'PAYMENT', severity: 'CRITICAL', bookingId: b.booking.id });
      const mine = await s.incidents.list(await as(a.pax.id), {});
      expect(mine.items.map((i) => i.id)).toEqual([r1.id]);

      const support = await as((await fx.admin('SUPPORT')).id);
      const all = (await s.incidents.list(support, { take: 100 })).items.map((i) => i.id);
      expect(all).toEqual(expect.arrayContaining([r1.id, r2.id]));
      expect((await s.incidents.list(support, { category: 'PAYMENT', severity: 'CRITICAL', take: 100 })).items.map((i) => i.id)).toContain(r2.id);
      expect((await s.incidents.list(support, { status: 'RESOLVED', take: 100 })).items.map((i) => i.id)).not.toContain(r1.id);

      const finance = await as((await fx.admin('FINANCE')).id);
      const money = (await s.incidents.list(finance, { take: 100 })).items.map((i) => i.id);
      expect(money).toContain(r2.id);
      expect(money).not.toContain(r1.id);
      await expect(s.incidents.get(finance, r1.id)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('échanges', () => {
    it('auteur et équipe s’écrivent, l’autre partie est prévenue, la personne visée ne peut pas écrire, un dossier clos refuse l’auteur', async () => {
      const { pax, driver, booking } = await accepted();
      const staff = await fx.admin('MODERATION');
      const res = await s.incidents.create(pax.id, { ...base, category: 'BEHAVIOR', bookingId: booking.id });
      const admin = await as(staff.id);

      await s.incidents.addMessage(admin, res.id, 'Pouvez-vous préciser l’heure ?');
      expect(await s.prisma.notification.count({ where: { userId: pax.id, type: 'INCIDENT_MESSAGE', channel: 'PUSH' } })).toBe(1);
      await s.incidents.addMessage(await as(pax.id), res.id, 'Vers 8 h 15.');
      expect(await s.prisma.notification.count({ where: { userId: staff.id, type: 'INCIDENT_MESSAGE', channel: 'PUSH' } })).toBe(1);
      await expect(s.incidents.addMessage(await as(driver.id), res.id, 'Je réponds')).rejects.toBeInstanceOf(NotFoundException);

      const view = (await s.incidents.get(await as(pax.id), res.id)) as any;
      expect(view.messages).toMatchObject([{ fromStaff: true }, { fromStaff: false }]);
      expect(JSON.stringify(view.messages)).not.toContain(staff.id);

      await s.incidentsAdmin.resolve(admin, res.id, { decision: 'Échange clos, aucun manquement établi.', outcome: 'NO_FINANCIAL_ACTION' });
      await expect(s.incidents.addMessage(await as(pax.id), res.id, 'Encore un mot')).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('avancement et actions', () => {
    it('suit les étapes, prévient l’auteur à chaque changement, refuse un retour à « Reçu » et la clôture sans décision', async () => {
      const { pax, booking } = await accepted();
      const staff = await as((await fx.admin('SUPPORT')).id);
      const res = await s.incidents.create(pax.id, { ...base, category: 'GPS', bookingId: booking.id });

      await s.incidentsAdmin.update(staff, res.id, { status: 'WAITING_DETAILS' });
      await s.incidentsAdmin.update(staff, res.id, { status: 'IN_REVIEW' });
      const row = await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } });
      expect(row).toMatchObject({ status: 'IN_REVIEW', handledBy: staff.id });
      const updates = await s.prisma.notification.findMany({ where: { userId: pax.id, type: 'INCIDENT_UPDATED', channel: 'PUSH' } });
      expect(updates.map((n) => (n.payload as any).status).sort()).toEqual(['IN_REVIEW', 'WAITING_DETAILS']);
      await expect(s.incidentsAdmin.update(staff, res.id, {})).rejects.toBeInstanceOf(BadRequestException);
      await expect(s.incidentsAdmin.resolve(staff, res.id, { decision: 'court', outcome: 'NO_FINANCIAL_ACTION' })).rejects.toThrow('décision motivée');
    });

    it('suspend le conducteur (modération seulement), escalade (gravité critique + alerte) et trace tout', async () => {
      const { pax, driver, booking } = await accepted();
      const support = await as((await fx.admin('SUPPORT')).id);
      const moderator = await as((await fx.admin('MODERATION')).id);
      const root = await fx.admin('SUPER_ADMIN');
      const res = await s.incidents.create(pax.id, { ...base, category: 'SAFETY', bookingId: booking.id });

      await expect(s.incidentsAdmin.update(support, res.id, { action: 'SUSPEND_DRIVER', note: 'Conduite dangereuse' })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(s.incidentsAdmin.update(moderator, res.id, { action: 'SUSPEND_DRIVER' })).rejects.toThrow('motif');
      const done = await s.incidentsAdmin.update(moderator, res.id, { action: 'SUSPEND_DRIVER', note: 'Conduite dangereuse' });
      expect(done).toMatchObject({ suspension: { status: 'SUSPENDED' } });
      expect((await s.prisma.user.findUniqueOrThrow({ where: { id: driver.id } })).status).toBe('SUSPENDED');

      await s.incidentsAdmin.update(support, res.id, { action: 'ESCALATE', note: 'Possible infraction pénale' });
      expect(await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } })).toMatchObject({ severity: 'CRITICAL', status: 'IN_REVIEW' });
      expect(await s.prisma.notification.count({ where: { userId: root.id, type: 'INCIDENT_ESCALATED', channel: 'PUSH' } })).toBe(1);
      expect(await s.prisma.auditLog.count({ where: { targetId: res.id, action: { in: ['INCIDENT_UPDATED', 'INCIDENT_ESCALATED'] } } })).toBe(3);
    });

    it('un autre rôle ne voit pas un dossier hors de son périmètre', async () => {
      const { pax, booking } = await accepted();
      const verification = await as((await fx.admin('VERIFICATION')).id);
      const res = await s.incidents.create(pax.id, { ...base, category: 'GPS', bookingId: booking.id });
      await expect(s.incidentsAdmin.update(verification, res.id, { status: 'IN_REVIEW' })).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('litige financier', () => {
    const pay = (id: string) => s.prisma.payment.findUniqueOrThrow({ where: { id }, include: { payout: true } });

    it('un incident de paiement gèle automatiquement les fonds et préviens le conducteur ; la résolution remboursée rembourse', async () => {
      const { pax, driver, booking, payment } = await accepted(2000);
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      expect(res.paymentFrozen).toBe(true);
      expect(await pay(payment.id)).toMatchObject({ status: 'DISPUTED' });
      expect(await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } })).toMatchObject({ paymentId: payment.id, paymentFrozen: true });
      expect(await s.prisma.notification.count({ where: { userId: driver.id, type: 'PAYMENT_DISPUTED', channel: 'PUSH' } })).toBe(1);

      // Un trajet terminé ne libère pas des fonds en litige
      await k.runTrip(driver.id, booking.tripId, (await s.prisma.trip.findUniqueOrThrow({ where: { id: booking.tripId } })).departureAt);
      expect(await pay(payment.id)).toMatchObject({ status: 'DISPUTED', payout: null });

      const support = await as((await fx.admin('SUPPORT')).id);
      const finance = await as((await fx.admin('FINANCE')).id);
      await expect(s.incidentsAdmin.resolve(support, res.id, { decision: 'Remboursement accordé après examen.', outcome: 'REFUND_FULL' })).rejects.toBeInstanceOf(ForbiddenException);
      await expect(s.incidentsAdmin.resolve(finance, res.id, { decision: 'Aucune action financière retenue.', outcome: 'NO_FINANCIAL_ACTION' })).rejects.toThrow('fonds sont gelés');

      const out = await s.incidentsAdmin.resolve(finance, res.id, { decision: 'Remboursement accordé après examen des preuves GPS.', outcome: 'REFUND_FULL' });
      expect(out).toMatchObject({ status: 'RESOLVED', outcome: 'REFUND_FULL' });
      expect(await pay(payment.id)).toMatchObject({ status: 'REFUNDED', refundedXof: 2000 });
      expect(await s.prisma.refund.count({ where: { paymentId: payment.id } })).toBe(1);
      expect(await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } })).toMatchObject({ status: 'RESOLVED', paymentFrozen: false, handledBy: finance.id });
      expect(await s.prisma.notification.count({ where: { userId: pax.id, type: 'INCIDENT_UPDATED', channel: 'PUSH' } })).toBe(1);
      await expect(s.incidentsAdmin.resolve(finance, res.id, { decision: 'Deuxième tentative de clôture.', outcome: 'REFUND_FULL' })).rejects.toBeInstanceOf(ConflictException);
    });

    it('un remboursement partiel rembourse le montant demandé et verse le reste au conducteur', async () => {
      const { pax, booking, payment } = await accepted(2000);
      const res = await s.incidents.create(pax.id, { ...base, category: 'BOOKING_DISPUTE', bookingId: booking.id });
      const finance = await as((await fx.admin('FINANCE')).id);
      await expect(s.incidentsAdmin.resolve(finance, res.id, { decision: 'Remboursement partiel décidé.', outcome: 'REFUND_PARTIAL' })).rejects.toThrow('montant');
      await s.incidentsAdmin.resolve(finance, res.id, { decision: 'Remboursement partiel décidé.', outcome: 'REFUND_PARTIAL', refundAmountXof: 500 });
      expect(await pay(payment.id)).toMatchObject({ status: 'PARTIALLY_REFUNDED', refundedXof: 500 });
    });

    it('la résolution en faveur du conducteur dégèle : fonds replacés en séquestre, puis libérés à la fin du trajet', async () => {
      const { pax, driver, booking, payment, trip } = await accepted(2000);
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      const finance = await as((await fx.admin('FINANCE')).id);
      const out = await s.incidentsAdmin.resolve(finance, res.id, { decision: 'Le paiement est conforme, classé sans suite.', outcome: 'RELEASE_TO_DRIVER', status: 'DISMISSED' });
      expect(out).toMatchObject({ status: 'DISMISSED' });
      expect(await pay(payment.id)).toMatchObject({ status: 'HELD' });
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      expect(await pay(payment.id)).toMatchObject({ status: 'RELEASED', payout: { status: 'PENDING' } });
    });

    it('lie le paiement indiqué (payeur ou conducteur seulement) et le gèle aussi', async () => {
      const { pax, driver, booking, payment } = await accepted(2000);
      const stranger = await fx.user();
      await expect(s.incidents.create(stranger.id, { ...base, category: 'PAYMENT', paymentId: payment.id })).rejects.toBeInstanceOf(NotFoundException);
      await expect(s.incidents.create(pax.id, { ...base, category: 'PAYMENT', paymentId: payment.id, bookingId: '00000000-0000-4000-8000-000000000000' })).rejects.toThrow('ne correspond pas');
      const res = await s.incidents.create(driver.id, { ...base, category: 'PAYMENT', paymentId: payment.id });
      expect(res.paymentFrozen).toBe(true);
      expect((await s.prisma.report.findUniqueOrThrow({ where: { id: res.id } })).targetId).toBe(pax.id);
      expect(booking.id).toBeTruthy();
    });

    it('un reversement déjà programmé est suspendu, puis relancé à la résolution', async () => {
      const { pax, driver, booking, payment, trip } = await accepted(2000);
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      expect(await pay(payment.id)).toMatchObject({ status: 'RELEASED', payout: { status: 'PENDING' } });
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      expect(res.paymentFrozen).toBe(true);
      expect((await pay(payment.id)).payout?.status).toBe('FROZEN');
      const finance = await as((await fx.admin('FINANCE')).id);
      await s.incidentsAdmin.resolve(finance, res.id, { decision: 'Le trajet a bien eu lieu, reversement maintenu.', outcome: 'RELEASE_TO_DRIVER' });
      expect((await pay(payment.id)).payout?.status).toBe('PENDING');
    });

    it('un gel impossible (reversement déjà payé) n’empêche pas l’enregistrement du dossier', async () => {
      const { pax, driver, booking, payment, trip } = await accepted(2000);
      await k.runTrip(driver.id, trip.id, trip.departureAt);
      await s.prisma.payout.update({ where: { paymentId: payment.id }, data: { status: 'PAID' } });
      const res = await s.incidents.create(pax.id, { ...base, category: 'PAYMENT', bookingId: booking.id });
      expect(res.paymentFrozen).toBe(false);
    });
  });

  describe('HTTP', () => {
    it('POST /incidents, lecture, échange et résolution par les bons rôles', async () => {
      const { pax, booking } = await accepted();
      const staff = await fx.admin('SUPPORT');
      const user = await http.auth(pax.id);
      const admin = await http.auth(staff.id);

      const created = await http.api().post('/api/v1/incidents').set('Authorization', user).send({ ...base, category: 'FRAUD', bookingId: booking.id }).expect(201);
      const id = created.body.id;
      await http.api().post('/api/v1/incidents').set('Authorization', user).send({ ...base, category: 'FRAUD' }).expect(400);
      await http.api().post('/api/v1/incidents').set('Authorization', user).send({ ...base, category: 'NOPE', bookingId: booking.id }).expect(400);
      await http.api().post('/api/v1/incidents').send({ ...base, category: 'FRAUD', bookingId: booking.id }).expect(401);

      await http.api().get(`/api/v1/incidents/${id}`).set('Authorization', user).expect(200);
      const list = await http.api().get('/api/v1/incidents?status=OPEN').set('Authorization', user).expect(200);
      expect(list.body.items.map((i: any) => i.id)).toContain(id);
      await http.api().post(`/api/v1/incidents/${id}/message`).set('Authorization', user).send({ body: 'Voici plus de détails.' }).expect(201);
      const upload = await http.api().post('/api/v1/incidents/upload-url').set('Authorization', user).send({ contentType: 'image/jpeg' }).expect(200);
      expect(upload.body.key).toContain(`incidents/${pax.id}/`);

      await http.api().put(`/api/v1/incidents/${id}`).set('Authorization', user).send({ status: 'IN_REVIEW' }).expect(403);
      await http.api().put(`/api/v1/incidents/${id}`).set('Authorization', admin).send({ status: 'IN_REVIEW' }).expect(200);
      await http.api().post(`/api/v1/incidents/${id}/resolve`).set('Authorization', user).send({ decision: 'Décision détaillée ici.', outcome: 'NO_FINANCIAL_ACTION' }).expect(403);
      await http.api().post(`/api/v1/incidents/${id}/resolve`).set('Authorization', admin).send({ decision: 'court', outcome: 'NO_FINANCIAL_ACTION' }).expect(400);
      await http.api().post(`/api/v1/incidents/${id}/resolve`).set('Authorization', admin).send({ decision: 'Décision détaillée ici.', outcome: 'NO_FINANCIAL_ACTION' }).expect(200);
    });
  });
});
