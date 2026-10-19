/** Notifications : centre in-app, préférences, plage silencieuse, canal e-mail, purge, envoi ciblé, statistiques. */
import { ConsoleEmailProvider } from '../src/notifications/email.provider';
import { NotificationCenterService } from '../src/notifications/notification-center.service';
import { NotificationsAdminService } from '../src/notifications/notifications-admin.service';
import { NotificationsService } from '../src/notifications/notifications.service';
import { RetentionService } from '../src/privacy/retention.service';
import { Fixture, buildServices } from './helpers';
import { bootApp } from './http-kit';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Notifications (centre, préférences, plage silencieuse)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const email = new ConsoleEmailProvider();
  const config: any = { get: () => true };
  const pushOk = { send: async (t: string[]) => ({ delivered: t.length, invalidTokens: [] as string[] }) } as any;
  const smsOk = { send: async () => undefined } as any;
  const notifications = new NotificationsService(s.prisma, pushOk, smsOk, config, email);
  const center = new NotificationCenterService(s.prisma, email);
  const adminService = new NotificationsAdminService(s.prisma, notifications, s.audit, s.settings);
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

  const inApp = (userId: string) => s.prisma.notification.findMany({ where: { userId, channel: 'IN_APP' }, orderBy: { createdAt: 'asc' } });
  // 21:30 UTC = 22:30 au Bénin
  const night = new Date(Date.UTC(2026, 5, 1, 21, 30));

  it('chaque événement crée une notification in-app en plus du push, sans doublon si l’événement est rejoué', async () => {
    const u = await fx.user({ token: true });
    await notifications.enqueue(u.id, 'BOOKING_ACCEPTED', { bookingId: 'b1' }, 'k-accepted');
    await notifications.enqueue(u.id, 'BOOKING_ACCEPTED', { bookingId: 'b1' }, 'k-accepted');
    expect(await s.prisma.notification.count({ where: { userId: u.id, channel: 'PUSH' } })).toBe(1);
    const rows = await inApp(u.id);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ status: 'SENT', type: 'BOOKING_ACCEPTED' });
    await notifications.dispatchBatch();
    expect(await inApp(u.id)).toHaveLength(1);
    await s.prisma.notification.deleteMany({ where: { dedupeKey: { startsWith: 'k-accepted' } } });
  });

  it('crée la ligne in-app au moment de l’envoi pour une ligne créée hors de enqueue', async () => {
    const u = await fx.user({ token: true });
    await s.prisma.notification.create({ data: { userId: u.id, channel: 'PUSH', type: 'DRIVER_VERIFIED', payload: {}, dedupeKey: 'direct-1' } });
    await notifications.dispatchBatch();
    await notifications.dispatchBatch();
    expect(await inApp(u.id)).toHaveLength(1);
    await s.prisma.notification.deleteMany({ where: { dedupeKey: { startsWith: 'direct-1' } } });
  });

  describe('centre de notifications', () => {
    it('liste paginée avec filtres lu / non lu / archivé, marque, archive et supprime', async () => {
      const u = await fx.user();
      const other = await fx.user();
      for (let i = 0; i < 4; i++) await notifications.enqueue(u.id, 'TRIP_STARTED', { tripId: `t${i}` }, `center-${u.id}-${i}`);
      const all = await center.list(u.id, {});
      expect(all).toMatchObject({ total: 4, unread: 4 });
      expect(all.items[0]).toMatchObject({ title: 'Trajet démarré', readAt: null });

      expect((await center.list(u.id, { take: 2, skip: 3 })).items).toHaveLength(1);

      const [a, b, c] = all.items;
      await center.markRead(u.id, a.id);
      await center.archive(u.id, b.id);
      expect((await center.list(u.id, { filter: 'unread' })).total).toBe(2);
      expect((await center.list(u.id, { filter: 'read' })).items.map((x) => x.id)).toEqual([a.id]);
      expect((await center.list(u.id, { filter: 'archived' })).items.map((x) => x.id)).toEqual([b.id]);
      expect((await center.list(u.id, {})).total).toBe(3);

      await center.markUnread(u.id, a.id);
      expect((await center.list(u.id, { filter: 'unread' })).total).toBe(3);
      expect(await center.readAll(u.id)).toEqual({ updated: 3 });
      expect((await center.list(u.id, {})).unread).toBe(0);

      await expect(center.markRead(other.id, c.id)).rejects.toThrow('introuvable');
      await expect(center.archive(other.id, c.id)).rejects.toThrow('introuvable');
      await expect(center.remove(other.id, c.id)).rejects.toThrow('introuvable');
      await center.remove(u.id, c.id);
      expect((await center.list(u.id, { filter: 'all' })).total).toBe(2);
    });

    it('ne montre que 30 jours d’historique et la purge n’efface que les lignes in-app anciennes', async () => {
      const u = await fx.user();
      const old = new Date(Date.now() - 31 * 86_400_000);
      await s.prisma.notification.createMany({
        data: [
          { userId: u.id, channel: 'IN_APP', type: 'TRIP_STARTED', payload: {}, status: 'SENT', createdAt: old },
          { userId: u.id, channel: 'IN_APP', type: 'TRIP_STARTED', payload: {}, status: 'SENT' },
          { userId: u.id, channel: 'PUSH', type: 'TRIP_STARTED', payload: {}, status: 'QUEUED', createdAt: old },
        ],
      });
      expect((await center.list(u.id, {})).total).toBe(1);
      const retention = new RetentionService(s.prisma, s.storage as any, config);
      const result = await retention.run();
      expect(result.inAppNotifications).toBeGreaterThanOrEqual(1);
      expect(await s.prisma.notification.count({ where: { userId: u.id, channel: 'IN_APP' } })).toBe(1);
      expect(await s.prisma.notification.count({ where: { userId: u.id, channel: 'PUSH', status: 'QUEUED' } })).toBe(1);
    });
  });

  describe('préférences', () => {
    it('renvoie les valeurs par défaut puis enregistre une mise à jour partielle', async () => {
      const u = await fx.user();
      expect(await center.preferences(u.id)).toMatchObject({ allowPush: true, allowSms: true, allowEmail: false, mutedTypes: [], quietStartHour: null, email: null });
      const next = await center.updatePreferences(u.id, { mutedTypes: ['REVIEW_REQUEST'], quietStartHour: 22, quietEndHour: 7 });
      expect(next).toMatchObject({ mutedTypes: ['REVIEW_REQUEST'], quietStartHour: 22, quietEndHour: 7, allowPush: true });
      expect((await center.updatePreferences(u.id, { allowSms: false })).mutedTypes).toEqual(['REVIEW_REQUEST']);
      expect((await center.updatePreferences(u.id, { quietStartHour: null, quietEndHour: null })).quietStartHour).toBeNull();
    });

    it('refuse : type critique ou inconnu, plage incomplète, e-mail invalide ou manquant', async () => {
      const u = await fx.user();
      await expect(center.updatePreferences(u.id, { mutedTypes: ['PAYMENT_CONFIRMED'] })).rejects.toThrow('non désactivables');
      await expect(center.updatePreferences(u.id, { mutedTypes: ['N_IMPORTE_QUOI'] })).rejects.toThrow('non désactivables');
      await expect(center.updatePreferences(u.id, { quietStartHour: 22 })).rejects.toThrow('deux heures');
      await expect(center.updatePreferences(u.id, { allowEmail: true })).rejects.toThrow('adresse e-mail');
      await expect(center.updatePreferences(u.id, { email: 'pas-un-email' })).rejects.toThrow('invalide');
    });

    it('un type désactivé ne produit ni push ni in-app ; un type critique passe toujours', async () => {
      const u = await fx.user({ token: true });
      await center.updatePreferences(u.id, { mutedTypes: ['REVIEW_REQUEST'] });
      await notifications.enqueue(u.id, 'REVIEW_REQUEST', {}, `muted-${u.id}`);
      expect(await s.prisma.notification.count({ where: { userId: u.id } })).toBe(0);
      await notifications.enqueue(u.id, 'REFUND_DONE', { amountXof: 500 }, `refund-${u.id}`);
      expect(await s.prisma.notification.count({ where: { userId: u.id } })).toBe(2);
    });
  });

  describe('plage silencieuse', () => {
    it('retient le push non critique jusqu’à la fin de la plage, sans consommer de tentative, mais pas le critique', async () => {
      const u = await fx.user({ token: true });
      const sent: string[] = [];
      const push = { send: async (t: string[], title: string) => { sent.push(title); return { delivered: t.length, invalidTokens: [] as string[] }; } } as any;
      const service = new NotificationsService(s.prisma, push, smsOk, config);
      await center.updatePreferences(u.id, { quietStartHour: 22, quietEndHour: 7 });
      await service.enqueue(u.id, 'REVIEW_REQUEST', {}, `quiet-a-${u.id}`);
      await service.enqueue(u.id, 'TRIP_REMINDER', { minutes: 60 }, `quiet-b-${u.id}`);

      // L'envoi réserve la ligne en comptant une tentative ; on reproduit cet état.
      await s.prisma.notification.updateMany({ where: { userId: u.id, channel: 'PUSH' }, data: { attempts: 1 } });
      const rows = await s.prisma.notification.findMany({ where: { userId: u.id, channel: 'PUSH' } });
      for (const r of rows) await service.deliver(r, night);

      expect(sent).toEqual(['Départ bientôt']);
      const held = await s.prisma.notification.findFirstOrThrow({ where: { userId: u.id, type: 'REVIEW_REQUEST', channel: 'PUSH' } });
      expect(held.status).toBe('QUEUED');
      expect(held.attempts).toBe(0); // la tentative réservée est rendue
      expect(held.lockedUntil).toEqual(new Date(Date.UTC(2026, 5, 2, 6, 0)));
      expect(await inApp(u.id)).toHaveLength(2);

      await s.prisma.notification.update({ where: { id: held.id }, data: { attempts: 1 } });
      await service.deliver({ ...held, attempts: 1 }, new Date(Date.UTC(2026, 5, 2, 12, 0)));
      expect(sent).toContain('Comment était votre trajet ?');
    });
  });

  /** Enregistre l'adresse, demande le code et le confirme (le fournisseur simulé garde le texte envoyé). */
  async function confirmEmail(userId: string, address: string) {
    await center.updatePreferences(userId, { email: address });
    await s.prisma.notificationEmail.deleteMany({ where: { userId } });
    await center.requestEmailCode(userId);
    const code = /(\d{6})/.exec(email.sent.filter((m) => m.to === address).at(-1)!.text)![1];
    return center.confirmEmail(userId, code);
  }

  describe('confirmation de l’adresse e-mail (L2)', () => {
    it('refuse d’activer le canal sans adresse confirmée, puis l’accepte après le code', async () => {
      const u = await fx.user();
      await center.updatePreferences(u.id, { email: 'bob@example.bj' });
      await expect(center.updatePreferences(u.id, { allowEmail: true })).rejects.toThrow('Confirmez');
      await confirmEmail(u.id, 'bob@example.bj');
      expect(await center.updatePreferences(u.id, { allowEmail: true })).toMatchObject({ allowEmail: true, emailConfirmed: true });
    });

    it('un mauvais code est refusé, le nombre d’essais est borné, un renvoi trop rapide aussi', async () => {
      const u = await fx.user();
      await center.updatePreferences(u.id, { email: 'carl@example.bj' });
      await center.requestEmailCode(u.id);
      await expect(center.requestEmailCode(u.id)).rejects.toMatchObject({ status: 429 });
      const code = /(\d{6})/.exec(email.sent.filter((m) => m.to === 'carl@example.bj').at(-1)!.text)![1];
      const wrong = code === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) await expect(center.confirmEmail(u.id, wrong)).rejects.toThrow('invalide');
      await expect(center.confirmEmail(u.id, code)).rejects.toMatchObject({ status: 429 });
    });

    it('changer d’adresse coupe le canal et exige une nouvelle confirmation ; aucun e-mail n’est mis en file', async () => {
      const u = await fx.user();
      await confirmEmail(u.id, 'dina@example.bj');
      await center.updatePreferences(u.id, { allowEmail: true });
      const changed = await center.updatePreferences(u.id, { email: 'autre@example.bj' });
      expect(changed).toMatchObject({ allowEmail: false, emailConfirmed: false });
      await s.prisma.userPreference.update({ where: { userId: u.id }, data: { allowEmail: true } }); // contournement direct de la base
      await notifications.enqueue(u.id, 'DRIVER_VERIFIED', {}, `unconfirmed-${u.id}`);
      expect(await s.prisma.notification.count({ where: { userId: u.id, channel: 'EMAIL' } })).toBe(0);
    });

    it('la base ne conserve pas l’adresse de confirmation en clair', async () => {
      const u = await fx.user();
      await confirmEmail(u.id, 'eve@example.bj');
      const row = await s.prisma.notificationEmail.findUniqueOrThrow({ where: { userId: u.id } });
      expect(JSON.stringify(row)).not.toContain('eve@example.bj');
    });
  });

  describe('SMS libres de l’équipe (L8)', () => {
    it('plafonne les SMS par administrateur et par jour, et ne garde que le début et un condensé du corps', async () => {
      await s.settings.set('limits.adminSmsPerDay', 2);
      try {
        const admin = await fx.admin('SUPPORT');
        const [a, b, c] = [await fx.user(), await fx.user(), await fx.user()];
        await adminService.send(admin.id, { userIds: [a.id, b.id], title: 'Bonjour', body: 'x'.repeat(200), channel: 'SMS' });
        await expect(adminService.send(admin.id, { userIds: [c.id], title: 'Bonjour', body: 'Encore un SMS', channel: 'SMS' })).rejects.toMatchObject({ status: 429 });
        const audit = await s.prisma.auditLog.findFirstOrThrow({ where: { actorId: admin.id, action: 'NOTIFICATION_SENT_ADMIN' } });
        const meta = audit.metadata as { bodyHash: string; bodyPreview: string };
        expect(meta.bodyHash).toMatch(/^[0-9a-f]{64}$/);
        expect(meta.bodyPreview.length).toBeLessThanOrEqual(40);
      } finally {
        await s.prisma.setting.deleteMany({ where: { key: 'limits.adminSmsPerDay' } });
        await s.settings.set('limits.adminSmsPerDay', 50);
        await s.prisma.setting.deleteMany({ where: { key: 'limits.adminSmsPerDay' } });
      }
    });
  });

  describe('canal e-mail', () => {
    it('envoie par le fournisseur seulement si la personne l’a activé avec une adresse', async () => {
      const u = await fx.user();
      const off = await fx.user();
      await confirmEmail(u.id, 'alice@example.bj');
      await center.updatePreferences(u.id, { allowEmail: true });
      await notifications.enqueue(u.id, 'DRIVER_VERIFIED', {}, `mail-${u.id}`);
      await notifications.enqueue(off.id, 'DRIVER_VERIFIED', {}, `mail-${off.id}`);
      expect(await s.prisma.notification.count({ where: { userId: off.id, channel: 'EMAIL' } })).toBe(0);
      await notifications.dispatchBatch();
      expect(email.sent.filter((m) => m.to === 'alice@example.bj')).toHaveLength(1);
    });
  });

  describe('envoi ciblé et statistiques (administration)', () => {
    it('envoie un message ciblé, audité, et refuse les destinataires inconnus', async () => {
      const admin = await fx.admin('SUPPORT');
      const u = await fx.user();
      const res = await adminService.send(admin.id, { userIds: [u.id, u.id], title: 'Bonjour', body: 'Message de test' });
      expect(res.recipients).toBe(1);
      expect((await inApp(u.id))[0]).toMatchObject({ type: 'ADMIN_MESSAGE' });
      expect(await s.prisma.auditLog.count({ where: { actorId: admin.id, action: 'NOTIFICATION_SENT_ADMIN' } })).toBe(1);
      await expect(adminService.send(admin.id, { userIds: ['00000000-0000-4000-8000-000000000000'], title: 'x', body: 'y' })).rejects.toThrow('introuvables');
    });

    it('compte les envois par canal et par type', async () => {
      const u = await fx.user({ token: true });
      await notifications.enqueue(u.id, 'TRIP_STARTED', {}, `stats-${u.id}`);
      await notifications.dispatchBatch();
      const stats = await adminService.stats({});
      expect(stats.channels.IN_APP.sent).toBeGreaterThan(0);
      expect(stats.types.TRIP_STARTED.PUSH.sent).toBeGreaterThan(0);
      await expect(adminService.stats({ from: new Date(), to: new Date(Date.now() - 1000) })).rejects.toThrow('précéder');
    });
  });

  describe('HTTP', () => {
    it('GET /notifications, lecture, archivage, suppression et préférences', async () => {
      const u = await fx.user();
      const token = await http.auth(u.id);
      await notifications.enqueue(u.id, 'TRIP_STARTED', {}, `http-${u.id}`);
      const list = await http.api().get('/api/v1/notifications?filter=unread').set('Authorization', token).expect(200);
      expect(list.body.items).toHaveLength(1);
      const id = list.body.items[0].id;
      await http.api().post(`/api/v1/notifications/${id}/read`).set('Authorization', token).expect(200);
      await http.api().post('/api/v1/notifications/read-all').set('Authorization', token).expect(200);
      await http.api().post(`/api/v1/notifications/${id}/archive`).set('Authorization', token).expect(200);
      await http.api().delete(`/api/v1/notifications/${id}`).set('Authorization', token).expect(200);
      await http.api().delete(`/api/v1/notifications/${id}`).set('Authorization', token).expect(404);
      const prefs = await http.api().put('/api/v1/notifications/preferences').set('Authorization', token).send({ quietStartHour: 22, quietEndHour: 6 }).expect(200);
      expect(prefs.body.quietStartHour).toBe(22);
      await http.api().put('/api/v1/notifications/preferences').set('Authorization', token).send({ mutedTypes: ['EMERGENCY_ALERT'] }).expect(400);
      await http.api().put('/api/v1/notifications/preferences').set('Authorization', token).send({ quietStartHour: 30 }).expect(400);
      await http.api().get('/api/v1/notifications/preferences').expect(401);
    });

    it('POST /notifications/send est réservé à l’équipe (SUPPORT, SUPER_ADMIN)', async () => {
      const u = await fx.user();
      const finance = await fx.admin('FINANCE');
      const support = await fx.admin('SUPPORT');
      const body = { userIds: [u.id], title: 'Titre', body: 'Corps du message' };
      await http.api().post('/api/v1/notifications/send').set('Authorization', await http.auth(u.id)).send(body).expect(403);
      await http.api().post('/api/v1/notifications/send').set('Authorization', await http.auth(finance.id)).send(body).expect(403);
      await http.api().post('/api/v1/notifications/send').set('Authorization', await http.auth(support.id)).send(body).expect(200);
      await http.api().get('/api/v1/admin/notifications/stats').set('Authorization', await http.auth(support.id)).expect(200);
      await http.api().get('/api/v1/admin/notifications/stats').set('Authorization', await http.auth(u.id)).expect(403);
    });
  });
});
