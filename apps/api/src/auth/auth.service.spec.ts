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
      update: jest.fn(async ({ data }) => {
        if (data.attempts) store.otp.attempts += 1;
      }),
      updateMany: jest.fn(async ({ data }) => {
        if (store.otp.consumedAt) return { count: 0 };
        store.otp.consumedAt = data.consumedAt;
        return { count: 1 };
      }),
    },
    user: { upsert: jest.fn().mockResolvedValue({ id: 'u1', status: 'ACTIVE' }) },
    authSession: {
      create: jest.fn().mockResolvedValue({ id: 's1' }),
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
    expect(tokens.refreshToken.startsWith('s1.')).toBe(true);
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
