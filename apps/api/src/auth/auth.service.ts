import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { SmsProvider } from '../sms/sms.provider';
import type { Env } from '../config/env';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly sms: SmsProvider,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** HMAC avec secret serveur : un OTP/refresh token n'est jamais stocké en clair. */
  private hash(value: string): string {
    return createHmac('sha256', this.config.get('JWT_REFRESH_SECRET', { infer: true })).update(value).digest('hex');
  }

  /** Code fixe de démonstration pour ce numéro, ou `undefined` (cas normal : code aléatoire envoyé par SMS). */
  private demoCodeFor(phone: string): string | undefined {
    if (!this.config.get('DEMO_MODE', { infer: true })) return undefined;
    const code = this.config.get('DEMO_OTP_CODE', { infer: true });
    if (!code) return undefined;
    const phones = this.config.get('DEMO_OTP_PHONES', { infer: true }).split(',').map((p) => p.trim());
    // « * » : tous les numéros (démonstration ouverte : chacun peut créer son compte de test et refaire le parcours d'inscription).
    return phones.includes('*') || phones.includes(phone) ? code : undefined;
  }

  async requestOtp(phone: string): Promise<{ sent: true }> {
    const maxPerHour = this.config.get('OTP_MAX_REQUESTS_PER_HOUR', { infer: true });
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const recent = await this.prisma.otpRequest.count({ where: { phone, createdAt: { gte: since } } });
    if (recent >= maxPerHour) {
      throw new HttpException('Trop de demandes. Réessayez plus tard.', HttpStatus.TOO_MANY_REQUESTS);
    }

    // Démonstration : les comptes listés dans DEMO_OTP_PHONES se connectent avec un code fixe, sans SMS (jamais hors DEMO_MODE, voir config/env.ts).
    const demoCode = this.demoCodeFor(phone);
    const code = demoCode ?? randomInt(0, 1_000_000).toString().padStart(6, '0');
    const ttl = this.config.get('OTP_TTL_SECONDS', { infer: true });
    await this.prisma.otpRequest.create({
      data: { phone, codeHash: this.hash(`${phone}:${code}`), expiresAt: new Date(Date.now() + ttl * 1000) },
    });
    if (!demoCode) await this.sms.send(phone, `Votre code YENAWA : ${code}. Valable ${Math.round(ttl / 60)} min.`);
    // Réponse identique que le numéro soit déjà inscrit ou non.
    return { sent: true };
  }

  async verifyOtp(phone: string, code: string, deviceInfo?: string): Promise<TokenPair> {
    const otp = await this.prisma.otpRequest.findFirst({
      where: { phone, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    const maxAttempts = this.config.get('OTP_MAX_ATTEMPTS', { infer: true });
    if (!otp || otp.attempts >= maxAttempts) {
      throw new UnauthorizedException('Code invalide ou expiré');
    }

    const expected = Buffer.from(otp.codeHash);
    const given = Buffer.from(this.hash(`${phone}:${code}`));
    const ok = expected.length === given.length && timingSafeEqual(expected, given);
    if (!ok) {
      await this.prisma.otpRequest.update({ where: { id: otp.id }, data: { attempts: { increment: 1 } } });
      throw new UnauthorizedException('Code invalide ou expiré');
    }

    // Consommation atomique : un seul appel concurrent peut utiliser ce code.
    const consumed = await this.prisma.otpRequest.updateMany({
      where: { id: otp.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) throw new UnauthorizedException('Code invalide ou expiré');
    const user = await this.prisma.user.upsert({
      where: { phone },
      update: {},
      create: { phone, preferences: { create: {} } },
    });
    if (user.status !== 'ACTIVE') throw new UnauthorizedException('Compte indisponible');
    return this.issueTokens(user.id, deviceInfo);
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const [sessionId, secret] = refreshToken.split('.');
    if (!sessionId || !secret) throw new UnauthorizedException();
    const session = await this.prisma.authSession.findUnique({ where: { id: sessionId } });
    const valid =
      session &&
      !session.revokedAt &&
      session.expiresAt > new Date() &&
      session.refreshTokenHash.length === this.hash(secret).length &&
      timingSafeEqual(Buffer.from(session.refreshTokenHash), Buffer.from(this.hash(secret)));
    if (!session || !valid) {
      // Réutilisation d'un jeton déjà tourné : on révoque la session par précaution.
      if (session && !session.revokedAt) {
        await this.prisma.authSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
      }
      throw new UnauthorizedException();
    }
    // Rotation atomique : un refresh token ne sert qu'une fois, même en cas d'appels concurrents.
    const rotated = await this.prisma.authSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (rotated.count !== 1) throw new UnauthorizedException();
    // La date de connexion d'origine est conservée : une rotation ne « rafraîchit » pas l'authentification.
    return this.issueTokens(session.userId, session.deviceInfo ?? undefined, session.authenticatedAt);
  }

  async logout(refreshToken: string): Promise<void> {
    const [sessionId] = refreshToken.split('.');
    if (!sessionId) return;
    await this.prisma.authSession.updateMany({ where: { id: sessionId, revokedAt: null }, data: { revokedAt: new Date() } });
  }

  private async issueTokens(userId: string, deviceInfo?: string, authenticatedAt?: Date): Promise<TokenPair> {
    const secret = randomBytes(32).toString('hex');
    const days = this.config.get('REFRESH_TTL_DAYS', { infer: true });
    const session = await this.prisma.authSession.create({
      data: {
        userId,
        deviceInfo,
        ...(authenticatedAt ? { authenticatedAt } : {}),
        refreshTokenHash: this.hash(secret),
        expiresAt: new Date(Date.now() + days * 86_400_000),
      },
    });
    const expiresIn = this.config.get('JWT_ACCESS_TTL', { infer: true });
    const accessToken = await this.jwt.signAsync({ sub: userId, sid: session.id }, { expiresIn: expiresIn as never });
    return { accessToken, refreshToken: `${session.id}.${secret}`, expiresIn };
  }
}
