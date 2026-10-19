/** Vérification d'identité sur la vraie base : dossier unique, décisions concurrentes, badge, accès, audit. */
import { ConflictException } from '@nestjs/common';
import { UsersService } from '../src/users/users.service';
import { Fixture, buildServices } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const DAY = 86_400_000;

run('Vérification d’identité (PostgreSQL)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  let seq = 0;

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await s.prisma.setting.deleteMany({ where: { key: 'identity.rejectedPurgeDays' } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  /** Dépose un dossier : le fichier est d'abord « envoyé » dans le stockage simulé. */
  async function submit(userId: string) {
    const storageKey = `identity/${userId}/${++seq}.jpg`;
    s.files.add(storageKey);
    return s.identity.submit(userId, { documentType: 'ID_CARD', storageKey });
  }

  const statusOf = async (id: string) => (await s.prisma.user.findUniqueOrThrow({ where: { id } })).identityStatus;

  it('n’accepte qu’un seul dossier en attente à la fois, même en concurrence', async () => {
    const u = await fx.user();
    const results = await Promise.allSettled([submit(u.id), submit(u.id), submit(u.id), submit(u.id)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await s.prisma.identityVerification.count({ where: { userId: u.id } })).toBe(1);
    expect(await s.prisma.identityVerification.count({ where: { userId: u.id, status: 'PENDING' } })).toBe(1);
    expect(await statusOf(u.id)).toBe('PENDING');
    await expect(submit(u.id)).rejects.toBeInstanceOf(ConflictException);
  });

  it('approbation et rejet concurrents : un seul gagne et l’état reste cohérent', async () => {
    const admin = await fx.admin('VERIFICATION');
    for (let i = 0; i < 4; i++) {
      const u = await fx.user();
      const doc = await submit(u.id);
      const results = await Promise.allSettled([
        s.identity.approve(admin.id, doc.id),
        s.identity.reject(admin.id, doc.id, { reason: 'Document illisible' }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const row = await s.prisma.identityVerification.findUniqueOrThrow({ where: { id: doc.id } });
      expect(['VERIFIED', 'REJECTED']).toContain(row.status);
      expect(await statusOf(u.id)).toBe(row.status);
      // Une seule notification : celle de la décision retenue.
      const notified = await s.prisma.notification.count({ where: { userId: u.id, type: { in: ['IDENTITY_VERIFIED', 'IDENTITY_REJECTED'] } } });
      expect(notified).toBe(1);
    }
  });

  it('le badge apparaît après approbation (annonce, recherche, profil) et disparaît après un rejet ultérieur', async () => {
    const admin = await fx.admin('VERIFICATION');
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const trip = await fx.trip(driver, 3, 5);
    const users = new UsersService(s.prisma, s.storage);
    const search = async () => {
      const res = await s.matching.search(pax.id, {
        originLat: 6.3703, originLng: 2.3912, destLat: 6.4969, destLng: 2.6289,
        departAt: new Date(Date.now() + 5 * 3_600_000), windowMin: 120, seats: 1, maxWalkM: 3000,
      });
      return res.results.find((r) => r.tripId === trip.id);
    };

    expect((await s.trips.detail(trip.id, pax.id)).driver.identityVerified).toBe(false);

    const doc = await submit(driver.id);
    expect((await s.trips.detail(trip.id, pax.id)).driver.identityVerified).toBe(false); // en attente : pas de badge

    await s.identity.approve(admin.id, doc.id);
    expect((await s.trips.detail(trip.id, pax.id)).driver.identityVerified).toBe(true);
    expect((await search())?.driver.identityVerified).toBe(true);
    expect((await users.me(driver.id)).identityVerified).toBe(true);
    expect(await s.identity.statusFor(pax.id, driver.id)).toEqual({ verified: true });

    await s.identity.reject(admin.id, doc.id, { reason: 'Pièce révoquée après contrôle' });
    expect((await s.trips.detail(trip.id, pax.id)).driver.identityVerified).toBe(false);
    expect((await search())?.driver.identityVerified).toBe(false);
    expect((await users.me(driver.id)).identityVerified).toBe(false);
    expect(await s.identity.statusFor(pax.id, driver.id)).toEqual({ verified: false });
  });

  it('le statut détaillé est réservé au propriétaire et aux administrateurs', async () => {
    const admin = await fx.admin('VERIFICATION');
    const owner = await fx.user();
    const stranger = await fx.user();
    const doc = await submit(owner.id);
    await s.identity.reject(admin.id, doc.id, { reason: 'Photo floue' });

    expect(await s.identity.statusFor(owner.id, owner.id)).toMatchObject({ status: 'REJECTED', rejectionReason: 'Photo floue', verified: false });
    expect(await s.identity.statusFor(admin.id, owner.id)).toMatchObject({ status: 'REJECTED', rejectionReason: 'Photo floue' });
    expect(await s.identity.statusFor(stranger.id, owner.id)).toEqual({ verified: false });
  });

  it('notifie la personne, fixe la date de purge configurée et autorise un nouveau dépôt après un rejet', async () => {
    const admin = await fx.admin('VERIFICATION');
    const u = await fx.user();
    await s.settings.set('identity.rejectedPurgeDays', 10);
    const doc = await submit(u.id);
    const res = await s.identity.reject(admin.id, doc.id, { reason: 'Pièce expirée' });

    const days = (res.purgeAfter.getTime() - Date.now()) / DAY;
    expect(days).toBeGreaterThan(9.9);
    expect(days).toBeLessThan(10.1);
    const row = await s.prisma.identityVerification.findUniqueOrThrow({ where: { id: doc.id } });
    expect(row.purgeAfter?.getTime()).toBe(res.purgeAfter.getTime());
    const note = await s.prisma.notification.findFirstOrThrow({ where: { userId: u.id, type: 'IDENTITY_REJECTED', channel: 'PUSH' } });
    expect(note.payload).toEqual({ note: 'Pièce expirée' });

    await expect(submit(u.id)).resolves.toMatchObject({ status: 'PENDING' });
  });

  it('refuse un rejet sans motif et une seconde décision sur le même dossier', async () => {
    const admin = await fx.admin('VERIFICATION');
    const u = await fx.user();
    const doc = await submit(u.id);
    await expect(s.identity.reject(admin.id, doc.id, { reason: '  ' })).rejects.toThrow('motif');
    await s.identity.approve(admin.id, doc.id);
    await expect(s.identity.approve(admin.id, doc.id)).rejects.toBeInstanceOf(ConflictException);
  });

  it('journalise la consultation du document et les décisions', async () => {
    const admin = await fx.admin('VERIFICATION');
    const u = await fx.user();
    const doc = await submit(u.id);
    const res = await s.identity.documentUrl(admin.id, doc.id);
    expect(res.expiresInSeconds).toBe(60);
    expect(res.url).toContain(':60:identity/');
    await s.identity.approve(admin.id, doc.id);

    const actions = (await s.prisma.auditLog.findMany({ where: { targetId: u.id }, select: { action: true, actorId: true } }))
      .map((l) => `${l.actorId === admin.id ? 'admin' : 'user'}:${l.action}`);
    expect(actions).toEqual(expect.arrayContaining(['user:IDENTITY_SUBMITTED', 'admin:IDENTITY_DOCUMENT_VIEWED', 'admin:IDENTITY_APPROVED']));
  });

  it('la file d’attente ne contient que les dossiers en attente, sans clé de stockage', async () => {
    const admin = await fx.admin('VERIFICATION');
    const waiting = await fx.user();
    const done = await fx.user();
    const w = await submit(waiting.id);
    const d = await submit(done.id);
    await s.identity.approve(admin.id, d.id);

    const list = await s.identity.pending(100, 0);
    expect(list.some((r) => r.id === w.id)).toBe(true);
    expect(list.some((r) => r.id === d.id)).toBe(false);
    expect(JSON.stringify(list)).not.toContain('storageKey');
  });

  it('le propriétaire lit son propre document (lien court, audité) ; un tiers non administrateur est refusé', async () => {
    const owner = await fx.user();
    const stranger = await fx.user();
    const admin = await fx.admin('VERIFICATION');
    await expect(s.identity.myDocumentUrl(owner.id)).rejects.toThrow(); // aucun dossier
    const doc = await submit(owner.id);
    const mine = await s.identity.myDocumentUrl(owner.id);
    expect(mine.expiresInSeconds).toBe(60);
    expect(mine.url).toContain(`identity/${owner.id}/`);
    await expect(s.identity.myDocumentUrl(stranger.id)).rejects.toThrow();
    const logs = await s.prisma.auditLog.findMany({ where: { targetId: owner.id, action: 'IDENTITY_DOCUMENT_VIEWED' } });
    expect(logs.some((l) => l.actorId === owner.id)).toBe(true);
    expect(doc.id).toBeTruthy();
    expect(admin.id).toBeTruthy();
  });

  it('le conducteur voit le badge Vérifié de chaque passager', async () => {
    const admin = await fx.admin('VERIFICATION');
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const trip = await fx.trip(driver, 3, 5);
    await s.prisma.booking.create({ data: { tripId: trip.id, passengerId: pax.id, seats: 1, status: 'PENDING' } as never });
    const read = async () => (await s.bookings.forTrip(driver.id, trip.id))[0].passenger.identityVerified;
    expect(await read()).toBe(false);
    const doc = await submit(pax.id);
    await s.identity.approve(admin.id, doc.id);
    expect(await read()).toBe(true);
  });
});
