import { HttpException, HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'crypto';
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

  /**
   * Demande de code. Plafonds, du plus fin au plus large : un code par minute et par numéro, 5 par heure et par numéro,
   * par heure et par adresse IP, et un volume global quotidien (coût SMS). La réponse reste identique que le numéro
   * soit inscrit ou non.
   */
  async requestOtp(phone: string, ip?: string): Promise<{ sent: true }> {
    const tooMany = () => new HttpException('Trop de demandes. Réessayez plus tard.', HttpStatus.TOO_MANY_REQUESTS);
    const now = Date.now();
    const minInterval = this.config.get('OTP_MIN_INTERVAL_SECONDS', { infer: true }) ?? 60;
    const maxPerHour = this.config.get('OTP_MAX_REQUESTS_PER_HOUR', { infer: true });
    const maxPerIp = this.config.get('OTP_MAX_REQUESTS_PER_IP_PER_HOUR', { infer: true }) ?? 20;
    const maxPerDay = this.config.get('OTP_MAX_REQUESTS_PER_DAY', { infer: true }) ?? 5000;
    const hourAgo = new Date(now - 3_600_000);

    if ((await this.prisma.otpRequest.count({ where: { phone, createdAt: { gte: new Date(now - minInterval * 1000) } } })) > 0) throw tooMany();
    if ((await this.prisma.otpRequest.count({ where: { phone, createdAt: { gte: hourAgo } } })) >= maxPerHour) throw tooMany();
    if (ip && (await this.prisma.otpRequest.count({ where: { requestIp: ip, createdAt: { gte: hourAgo } } })) >= maxPerIp) throw tooMany();
    if ((await this.prisma.otpRequest.count({ where: { createdAt: { gte: new Date(now - 86_400_000) } } })) >= maxPerDay) throw tooMany();

    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const ttl = this.config.get('OTP_TTL_SECONDS', { infer: true });
    await this.prisma.otpRequest.create({
      data: { phone, requestIp: ip ?? null, codeHash: this.hash(`${phone}:${code}`), expiresAt: new Date(now + ttl * 1000) },
    });
    await this.sms.send(phone, `Votre code Covoiturage : ${code}. Valable ${Math.round(ttl / 60)} min.`);
    return { sent: true };
  }

  async verifyOtp(phone: string, code: string, deviceInfo?: string): Promise<TokenPair> {
    const now = new Date();
    const otp = await this.prisma.otpRequest.findFirst({
      where: { phone, consumedAt: null, expiresAt: { gt: now } },
      orderBy: { createdAt: 'desc' },
    });
    if (!otp) throw new UnauthorizedException('Code invalide ou expiré');

    // Réservation atomique de l'essai AVANT toute comparaison : des appels simultanés ne peuvent pas dépasser le maximum.
    const maxAttempts = this.config.get('OTP_MAX_ATTEMPTS', { infer: true });
    const reserved = await this.prisma.otpRequest.updateMany({
      where: { id: otp.id, attempts: { lt: maxAttempts }, consumedAt: null, expiresAt: { gt: now } },
      data: { attempts: { increment: 1 } },
    });
    if (reserved.count !== 1) throw new UnauthorizedException('Code invalide ou expiré');

    const expected = Buffer.from(otp.codeHash);
    const given = Buffer.from(this.hash(`${phone}:${code}`));
    const ok = expected.length === given.length && timingSafeEqual(expected, given);
    if (!ok) throw new UnauthorizedException('Code invalide ou expiré');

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

  /** Vrai si le secret présenté correspond au haché stocké (comparaison à temps constant). */
  private secretMatches(storedHash: string, secret: string): boolean {
    const given = this.hash(secret);
    return storedHash.length === given.length && timingSafeEqual(Buffer.from(storedHash), Buffer.from(given));
  }

  /** Révoque toute la famille de rotation (la session et ses descendantes) encore active. */
  private revokeFamily(session: { id: string; familyId: string | null }) {
    const family = session.familyId ?? session.id;
    return this.prisma.authSession.updateMany({
      where: { revokedAt: null, OR: [{ familyId: family }, { id: family }] },
      data: { revokedAt: new Date() },
    });
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const [sessionId, secret] = refreshToken.split('.');
    if (!sessionId || !secret) throw new UnauthorizedException();
    const session = await this.prisma.authSession.findUnique({ where: { id: sessionId } });
    if (!session) throw new UnauthorizedException();

    if (!this.secretMatches(session.refreshTokenHash, secret)) {
      // Secret erroné : la session est révoquée par précaution (sans toucher au reste de la famille).
      if (!session.revokedAt) await this.prisma.authSession.update({ where: { id: session.id }, data: { revokedAt: new Date() } });
      throw new UnauthorizedException();
    }
    if (session.revokedAt) {
      // Jeton authentique déjà tourné : il a été copié. Toute la famille est révoquée, la victime se reconnectera.
      await this.revokeFamily(session);
      throw new UnauthorizedException();
    }
    if (session.expiresAt <= new Date()) throw new UnauthorizedException();

    // Rotation atomique : un refresh token ne sert qu'une fois, même en cas d'appels concurrents.
    const rotated = await this.prisma.authSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (rotated.count !== 1) throw new UnauthorizedException();
    // La date de connexion d'origine et la famille sont conservées : une rotation ne « rafraîchit » pas l'authentification.
    return this.issueTokens(session.userId, session.deviceInfo ?? undefined, session.authenticatedAt, session.familyId ?? session.id);
  }

  /** La déconnexion exige le secret du jeton : un identifiant de session seul (visible dans le jeton d'accès) ne suffit pas. */
  async logout(refreshToken: string): Promise<void> {
    const [sessionId, secret] = refreshToken.split('.');
    if (!sessionId || !secret) return;
    const session = await this.prisma.authSession.findUnique({ where: { id: sessionId } });
    if (!session || !this.secretMatches(session.refreshTokenHash, secret)) return;
    await this.revokeFamily(session);
  }

  private async issueTokens(userId: string, deviceInfo?: string, authenticatedAt?: Date, familyId?: string): Promise<TokenPair> {
    const secret = randomBytes(32).toString('hex');
    const id = randomUUID();
    const days = this.config.get('REFRESH_TTL_DAYS', { infer: true });
    const session = await this.prisma.authSession.create({
      data: {
        id,
        familyId: familyId ?? id,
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
