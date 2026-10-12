import { RetentionService } from '../src/privacy/retention.service';
import { PrismaService } from '../src/prisma/prisma.service';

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
