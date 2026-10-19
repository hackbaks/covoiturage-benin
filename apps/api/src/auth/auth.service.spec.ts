import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { AuthService } from './auth.service';

const config = {
  get: (key: string) =>
    ({
      JWT_REFRESH_SECRET: 'r'.repeat(32),
      OTP_TTL_SECONDS: 300,
      OTP_MAX_ATTEMPTS: 3,
      OTP_MAX_REQUESTS_PER_HOUR: 2,
      OTP_MIN_INTERVAL_SECONDS: 60,
      OTP_MAX_REQUESTS_PER_IP_PER_HOUR: 3,
      OTP_MAX_REQUESTS_PER_DAY: 10,
      REFRESH_TTL_DAYS: 30,
      JWT_ACCESS_TTL: '15m',
    })[key],
};

function build() {
  const store: { otp?: any } = {};
  const prisma: any = {
    otpRequest: {
      count: jest.fn().mockResolvedValue(0),
      create: jest.fn(async ({ data }) => (store.otp = { id: 'o1', attempts: 0, consumedAt: null, ...data })),
      findFirst: jest.fn(async () => store.otp ?? null),
      // updateMany se comporte comme la base : les conditions du `where` sont évaluées avant l'écriture.
      updateMany: jest.fn(async ({ where, data }) => {
        const o = store.otp;
        if (!o || o.id !== where.id) return { count: 0 };
        if (where.consumedAt === null && o.consumedAt) return { count: 0 };
        if (where.attempts?.lt !== undefined && !(o.attempts < where.attempts.lt)) return { count: 0 };
        if (where.expiresAt?.gt && !(o.expiresAt > where.expiresAt.gt)) return { count: 0 };
        if (data.attempts?.increment) o.attempts += data.attempts.increment;
        if (data.consumedAt) o.consumedAt = data.consumedAt;
        return { count: 1 };
      }),
    },
    user: { upsert: jest.fn().mockResolvedValue({ id: 'u1', status: 'ACTIVE' }) },
    authSession: {
      create: jest.fn(async ({ data }) => ({ id: data.id ?? 's1', ...data })),
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const sent: string[] = [];
  const sms: any = { send: jest.fn(async (_p: string, m: string) => void sent.push(m)) };
  const jwt = new JwtService({ secret: 'a'.repeat(32) });
  const service = new AuthService(prisma, jwt, sms, config as any);
  return { service, prisma, sent, store };
}

describe('AuthService', () => {
  it('stocke le code haché, jamais en clair', async () => {
    const { service, store, sent } = build();
    await service.requestOtp('+22901000000');
    const code = sent[0].match(/\d{6}/)![0];
    expect(store.otp.codeHash).not.toContain(code);
  });

  it('refuse au-delà de la limite de demandes par heure', async () => {
    const { service, prisma } = build();
    prisma.otpRequest.count.mockResolvedValue(2);
    await expect(service.requestOtp('+22901000000')).rejects.toMatchObject({ status: 429 });
  });

  it('accepte le bon code et émet une paire de jetons', async () => {
    const { service, sent } = build();
    await service.requestOtp('+22901000000');
    const code = sent[0].match(/\d{6}/)![0];
    const tokens = await service.verifyOtp('+22901000000', code);
    expect(tokens.accessToken).toBeTruthy();
    expect(tokens.refreshToken).toMatch(/^[0-9a-f-]{36}\.[0-9a-f]{64}$/);
  });

  it('refuse un mauvais code et compte la tentative', async () => {
    const { service, store } = build();
    await service.requestOtp('+22901000000');
    await expect(service.verifyOtp('+22901000000', '000000')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(store.otp.attempts).toBe(1);
  });

  it('bloque après trop de tentatives, même avec le bon code', async () => {
    const { service, sent, store } = build();
    await service.requestOtp('+22901000000');
    const code = sent[0].match(/\d{6}/)![0];
    store.otp.attempts = 3;
    await expect(service.verifyOtp('+22901000000', code)).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("un code ne peut être consommé qu'une fois (appels concurrents)", async () => {
    const { service, sent } = build();
    await service.requestOtp('+22901000000');
    const code = sent[0].match(/\d{6}/)![0];
    const results = await Promise.allSettled([
      service.verifyOtp('+22901000000', code),
      service.verifyOtp('+22901000000', code),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it("conserve la date de connexion d'origine lors de la rotation du refresh token", async () => {
    const { service, prisma } = build();
    const original = new Date('2026-10-12T06:00:00Z');
    const secret = 'secret-de-test';
    const hash = (service as any).hash(secret);
    prisma.authSession.findUnique.mockResolvedValue({
      id: 's1', userId: 'u1', refreshTokenHash: hash, revokedAt: null, deviceInfo: null,
      authenticatedAt: original, expiresAt: new Date(Date.now() + 10_000),
    });
    await service.refresh(`s1.${secret}`);
    expect(prisma.authSession.create.mock.calls[0][0].data.authenticatedAt).toEqual(original);
  });

  it('révoque la session si un refresh token invalide est présenté', async () => {
    const { service, prisma } = build();
    prisma.authSession.findUnique.mockResolvedValue({
      id: 's1',
      userId: 'u1',
      refreshTokenHash: 'x'.repeat(64),
      revokedAt: null,
      expiresAt: new Date(Date.now() + 10_000),
    });
    await expect(service.refresh('s1.mauvais')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.authSession.update).toHaveBeenCalled();
  });
});

describe('AuthService : plafonds de demandes de code', () => {
  it('impose un délai minimal entre deux demandes pour un même numéro', async () => {
    const { service, prisma } = build();
    prisma.otpRequest.count.mockImplementation(async ({ where }: any) => (where.phone && Date.now() - where.createdAt.gte.getTime() < 61_000 ? 1 : 0));
    await expect(service.requestOtp('+22901000000', '1.1.1.1')).rejects.toMatchObject({ status: 429 });
    expect(prisma.otpRequest.create).not.toHaveBeenCalled();
  });

  it('plafonne les demandes par adresse IP et par heure', async () => {
    const { service, prisma } = build();
    prisma.otpRequest.count.mockImplementation(async ({ where }: any) => (where.requestIp === '9.9.9.9' ? 3 : 0));
    await expect(service.requestOtp('+22901000000', '9.9.9.9')).rejects.toMatchObject({ status: 429 });
    await expect(service.requestOtp('+22901000001', '8.8.8.8')).resolves.toEqual({ sent: true });
  });

  it('plafonne le volume global quotidien', async () => {
    const { service, prisma } = build();
    prisma.otpRequest.count.mockImplementation(async ({ where }: any) => (!where.phone && !where.requestIp ? 10 : 0));
    await expect(service.requestOtp('+22901000000', '1.1.1.1')).rejects.toMatchObject({ status: 429 });
  });

  it('enregistre l’adresse IP de la demande et garde une réponse uniforme', async () => {
    const { service, prisma } = build();
    expect(await service.requestOtp('+22901000000', '4.4.4.4')).toEqual({ sent: true });
    expect(prisma.otpRequest.create.mock.calls[0][0].data.requestIp).toBe('4.4.4.4');
  });
});

describe('AuthService : essais de code (atomiques)', () => {
  it('100 essais simultanés ne dépassent jamais OTP_MAX_ATTEMPTS', async () => {
    const { service, store } = build();
    await service.requestOtp('+22901000000');
    const results = await Promise.allSettled(Array.from({ length: 100 }, () => service.verifyOtp('+22901000000', '000000')));
    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    expect(store.otp.attempts).toBe(3);
  });

  it('le bon code est refusé une fois les essais épuisés, même après une rafale', async () => {
    const { service, sent, store } = build();
    await service.requestOtp('+22901000000');
    const code = sent[0].match(/\d{6}/)![0];
    await Promise.allSettled(Array.from({ length: 10 }, () => service.verifyOtp('+22901000000', '000000')));
    await expect(service.verifyOtp('+22901000000', code)).rejects.toBeInstanceOf(UnauthorizedException);
    expect(store.otp.consumedAt).toBeFalsy();
  });
});

describe('AuthService : rotation et rejeu du refresh token', () => {
  const live = (over: any = {}) => ({
    id: 's1', userId: 'u1', familyId: 'fam', refreshTokenHash: '', revokedAt: null, deviceInfo: null,
    authenticatedAt: new Date(), expiresAt: new Date(Date.now() + 10_000), ...over,
  });

  it('conserve la famille à la rotation : la nouvelle session reste dans la même famille', async () => {
    const { service, prisma } = build();
    prisma.authSession.findUnique.mockResolvedValue(live({ refreshTokenHash: (service as any).hash('sec') }));
    await service.refresh('s1.sec');
    expect(prisma.authSession.create.mock.calls[0][0].data.familyId).toBe('fam');
  });

  it('une première session ouvre sa propre famille', async () => {
    const { service, prisma, sent } = build();
    await service.requestOtp('+22901000000');
    await service.verifyOtp('+22901000000', sent[0].match(/\d{6}/)![0]);
    const data = prisma.authSession.create.mock.calls[0][0].data;
    expect(data.familyId).toBe(data.id);
  });

  it('le rejeu d’un jeton déjà tourné (voleur) révoque toute la famille, victime comprise', async () => {
    const { service, prisma } = build();
    prisma.authSession.findUnique.mockResolvedValue(live({ refreshTokenHash: (service as any).hash('sec'), revokedAt: new Date() }));
    await expect(service.refresh('s1.sec')).rejects.toBeInstanceOf(UnauthorizedException);
    const call = prisma.authSession.updateMany.mock.calls.find(([a]: any) => a.where.OR);
    expect(call).toBeTruthy();
    expect(call[0].where).toMatchObject({ revokedAt: null, OR: [{ familyId: 'fam' }, { id: 'fam' }] });
  });

  it('un secret inconnu sur une session déjà tournée ne révoque pas la famille', async () => {
    const { service, prisma } = build();
    prisma.authSession.findUnique.mockResolvedValue(live({ refreshTokenHash: 'x'.repeat(64), revokedAt: new Date() }));
    await expect(service.refresh('s1.mauvais')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.authSession.updateMany.mock.calls.find(([a]: any) => a.where.OR)).toBeUndefined();
  });

  it('une session expirée est refusée sans révocation de famille', async () => {
    const { service, prisma } = build();
    prisma.authSession.findUnique.mockResolvedValue(live({ refreshTokenHash: (service as any).hash('sec'), expiresAt: new Date(Date.now() - 1000) }));
    await expect(service.refresh('s1.sec')).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.authSession.updateMany).not.toHaveBeenCalled();
  });
});

describe('AuthService.logout', () => {
  it('révoque la famille quand le secret est correct', async () => {
    const { service, prisma } = build();
    prisma.authSession.findUnique.mockResolvedValue({ id: 's1', familyId: 'fam', refreshTokenHash: (service as any).hash('sec') });
    await service.logout('s1.sec');
    expect(prisma.authSession.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ revokedAt: null, OR: [{ familyId: 'fam' }, { id: 'fam' }] }) }),
    );
  });

  it('ne révoque rien sans le secret du jeton (identifiant de session seul)', async () => {
    const { service, prisma } = build();
    prisma.authSession.findUnique.mockResolvedValue({ id: 's1', familyId: 'fam', refreshTokenHash: (service as any).hash('sec') });
    await service.logout('s1.faux');
    await service.logout('s1');
    expect(prisma.authSession.updateMany).not.toHaveBeenCalled();
  });
});
