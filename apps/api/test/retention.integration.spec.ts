import { RetentionService } from '../src/privacy/retention.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { Fixture, buildServices } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const DAY = 86_400_000;

run('Conservation des données (PostgreSQL)', () => {
  const prisma = new PrismaService();
  const deleted: string[] = [];
  const service = new RetentionService(prisma, { delete: async (k: string) => void deleted.push(k) } as never, { get: () => true } as never);
  const phone = `+2290199${Math.floor(100000 + Math.random() * 899999)}`;
  let userId = '';
  const now = new Date();

  beforeAll(async () => {
    await prisma.$connect();
    userId = (await prisma.user.create({ data: { phone, firstName: 'Purge', consentAt: now } })).id;
  });

  afterAll(async () => {
    await prisma.notification.deleteMany({ where: { userId } });
    await prisma.authSession.deleteMany({ where: { userId } });
    await prisma.otpRequest.deleteMany({ where: { phone } });
    await prisma.user.delete({ where: { id: userId } });
    await prisma.$disconnect();
  });

  it('supprime ce qui est échu et conserve ce qui est récent ou en attente', async () => {
    const old = new Date(now.getTime() - 400 * DAY);
    const recent = new Date(now.getTime() - 2 * 3_600_000);
    await prisma.otpRequest.createMany({
      data: [
        { phone, codeHash: 'x', expiresAt: new Date(now.getTime() - 3 * DAY) },
        { phone, codeHash: 'y', expiresAt: recent },
      ],
    });
    await prisma.authSession.createMany({
      data: [
        { userId, refreshTokenHash: 'a', expiresAt: old },
        { userId, refreshTokenHash: 'b', expiresAt: new Date(now.getTime() + 10 * DAY) },
      ],
    });
    await prisma.notification.createMany({
      data: [
        { userId, channel: 'PUSH', type: 'T', payload: {}, status: 'SENT', createdAt: old },
        { userId, channel: 'PUSH', type: 'T', payload: {}, status: 'QUEUED', createdAt: old },
        { userId, channel: 'PUSH', type: 'T', payload: {}, status: 'SENT', createdAt: recent },
      ],
    });

    const result = await service.run(now);
    expect(Object.values(result).every((n) => n >= 0)).toBe(true);

    expect(await prisma.otpRequest.count({ where: { phone } })).toBe(1);
    expect(await prisma.authSession.count({ where: { userId } })).toBe(1);
    // L'ancienne notification envoyée part ; celle encore en file et la récente restent.
    expect(await prisma.notification.count({ where: { userId } })).toBe(2);
    expect(await prisma.notification.count({ where: { userId, status: 'QUEUED' } })).toBe(1);
  });

  it('est idempotent', async () => {
    const again = await service.run(now);
    expect(again.otp).toBe(0);
    expect(again.sessions).toBe(0);
  });
});

run('Conservation : garde-fous (PostgreSQL)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const failing = new Set<string>();
  const storage = {
    delete: async (key: string) => {
      if (failing.has(key)) throw new Error('stockage indisponible');
    },
  };
  const service = new RetentionService(s.prisma, storage as never, { get: () => true } as never);
  const now = new Date();
  const old = new Date(now.getTime() - 400 * DAY);

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  async function chat() {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const trip = await fx.trip(driver, 3, 48);
    const booking = await s.bookings.create(pax.id, { tripId: trip.id, seats: 1 });
    return { driver, pax, trip, booking };
  }

  it('garde les messages cités par un signalement ouvert, supprime les autres messages échus', async () => {
    const a = await chat();
    const b = await chat();
    const evidence = await s.prisma.message.create({ data: { bookingId: a.booking.id, senderId: a.pax.id, body: 'preuve', createdAt: old } });
    const plain = await s.prisma.message.create({ data: { bookingId: b.booking.id, senderId: b.pax.id, body: 'banal', createdAt: old } });
    await s.prisma.report.create({ data: { authorId: a.driver.id, targetId: a.pax.id, reason: 'HARASSMENT', messageId: evidence.id } });

    await service.run(now);

    expect(await s.prisma.message.findUnique({ where: { id: evidence.id } })).not.toBeNull();
    expect(await s.prisma.message.findUnique({ where: { id: plain.id } })).toBeNull();
  });

  it('libère les messages quand le signalement est clos depuis plus longtemps que sa durée de conservation', async () => {
    const a = await chat();
    const msg = await s.prisma.message.create({ data: { bookingId: a.booking.id, senderId: a.pax.id, body: 'ancien', createdAt: old } });
    const longAgo = new Date(now.getTime() - 800 * DAY);
    await s.prisma.report.create({
      data: { authorId: a.driver.id, targetId: a.pax.id, reason: 'OTHER', messageId: msg.id, status: 'RESOLVED', handledAt: longAgo, createdAt: longAgo },
    });
    await service.run(now);
    expect(await s.prisma.message.findUnique({ where: { id: msg.id } })).toBeNull();
  });

  it('ne purge pas la position d’un trajet en cours, mais purge celle d’un trajet terminé', async () => {
    const driver = await fx.user({ driver: true });
    const inProgress = await fx.trip(driver, 3, 48);
    const finished = await fx.trip(driver, 3, 72);
    await s.prisma.trip.update({ where: { id: inProgress.id }, data: { status: 'IN_PROGRESS' } });
    await s.prisma.trip.update({ where: { id: finished.id }, data: { status: 'COMPLETED' } });
    for (const id of [inProgress.id, finished.id]) {
      await s.prisma.$executeRaw`INSERT INTO "TripLocation" ("tripId","position","updatedAt") VALUES (${id}, ST_SetSRID(ST_MakePoint(2.39, 6.37), 4326)::geography, ${old})`;
    }
    await service.run(now);
    expect(await s.prisma.tripLocation.findUnique({ where: { tripId: inProgress.id } })).not.toBeNull();
    expect(await s.prisma.tripLocation.findUnique({ where: { tripId: finished.id } })).toBeNull();
  });

  it('un fichier impossible à supprimer ne bloque pas la purge des autres pièces refusées', async () => {
    const driver = await fx.user({ driver: true });
    const gone = await s.prisma.driverDocument.create({ data: { driverId: driver.id, type: 'OTHER', storageKey: `t/${driver.id}/ok`, status: 'REJECTED', createdAt: old } });
    const stuck = await s.prisma.driverDocument.create({ data: { driverId: driver.id, type: 'OTHER', storageKey: `t/${driver.id}/stuck`, status: 'REJECTED', createdAt: new Date(old.getTime() - DAY) } });
    failing.add(stuck.storageKey);

    const result = await service.run(now);

    expect(result.rejectedDocuments).toBeGreaterThanOrEqual(1);
    expect(await s.prisma.driverDocument.findUnique({ where: { id: gone.id } })).toBeNull();
    expect(await s.prisma.driverDocument.findUnique({ where: { id: stuck.id } })).not.toBeNull(); // conservé, retenté demain
    failing.clear();
  });
});

run('Conservation : documents d’identité rejetés (PostgreSQL)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  const failing = new Set<string>();
  const deleted: string[] = [];
  const storage = {
    delete: async (key: string) => {
      if (failing.has(key)) throw new Error('stockage indisponible');
      deleted.push(key);
    },
  };
  const service = new RetentionService(s.prisma, storage as never, { get: () => true } as never);
  const now = new Date();

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  const doc = (userId: string, tag: string, data: Record<string, unknown>) =>
    s.prisma.identityVerification.create({
      data: { userId, documentType: 'ID_CARD', storageKey: `identity/${userId}/${tag}.jpg`, ...data } as never,
    });

  it('supprime les rejetés échus (objet et ligne) sans toucher aux validés, en attente ou non échus', async () => {
    const u = await fx.user();
    const due = await doc(u.id, 'due', { status: 'REJECTED', purgeAfter: new Date(now.getTime() - DAY), createdAt: new Date(now.getTime() - 40 * DAY) });
    const notYet = await doc(u.id, 'notyet', { status: 'REJECTED', purgeAfter: new Date(now.getTime() + 5 * DAY) });
    const verified = await doc(u.id, 'verified', { status: 'VERIFIED', createdAt: new Date(now.getTime() - 900 * DAY) });
    const pending = await doc(u.id, 'pending', { status: 'PENDING', createdAt: new Date(now.getTime() - 900 * DAY) });

    const result = await service.run(now);

    expect(result.rejectedIdentities).toBeGreaterThanOrEqual(1);
    expect(deleted).toContain(due.storageKey);
    expect(await s.prisma.identityVerification.findUnique({ where: { id: due.id } })).toBeNull();
    for (const kept of [notYet, verified, pending]) {
      expect(await s.prisma.identityVerification.findUnique({ where: { id: kept.id } })).not.toBeNull();
      expect(deleted).not.toContain(kept.storageKey);
    }
  });

  it('conserve une trace d’audit de la purge, sans donnée personnelle', async () => {
    const u = await fx.user();
    const due = await doc(u.id, 'audit', { status: 'REJECTED', purgeAfter: new Date(now.getTime() - DAY) });
    await service.run(now);

    const log = await s.prisma.auditLog.findFirstOrThrow({ where: { action: 'IDENTITY_PURGED', targetId: u.id } });
    expect(log.metadata).toEqual({ verificationId: due.id });
    expect(JSON.stringify(log)).not.toContain('identity/');
  });

  it('un fichier impossible à supprimer ne bloque pas la purge des autres, et reste retenté', async () => {
    const u = await fx.user();
    const stuck = await doc(u.id, 'stuck', { status: 'REJECTED', purgeAfter: new Date(now.getTime() - 2 * DAY) });
    const fine = await doc(u.id, 'fine', { status: 'REJECTED', purgeAfter: new Date(now.getTime() - DAY) });
    failing.add(stuck.storageKey);

    await service.run(now);

    expect(await s.prisma.identityVerification.findUnique({ where: { id: fine.id } })).toBeNull();
    expect(await s.prisma.identityVerification.findUnique({ where: { id: stuck.id } })).not.toBeNull();
    failing.clear();
    await service.run(now);
    expect(await s.prisma.identityVerification.findUnique({ where: { id: stuck.id } })).toBeNull();
  });
});
