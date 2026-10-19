import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { AuditService } from '../admin/audit.service';
import type { Env } from '../config/env';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { SmsProvider } from '../sms/sms.provider';
import { PaymentMethod } from './constants';
import { isValidPaymentPhone, maskPhone } from './phone';
import { deriveKey } from './secrets';

const CODE_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = 60_000;
const DAY_MS = 24 * 3_600_000;
/** Plafonds d'envoi de SMS de vérification (première demande comprise) : coût et harcèlement d'un numéro tiers. */
const MAX_CODES_PER_USER_PER_DAY = 5;
const MAX_CODES_PER_NUMBER_PER_DAY = 3;
const DEFAULT_HOLD_HOURS = 48;
const numberOr = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

/**
 * Numéro de reversement dédié du conducteur. Les reversements ne partent que vers un numéro dont le titulaire a
 * prouvé la maîtrise en saisissant un code reçu par SMS sur ce numéro. Attention : le code part vers le NOUVEAU numéro,
 * il ne prouve donc pas que le demandeur est le titulaire du compte. Les protections contre un compte détourné sont :
 * authentification récente exigée (contrôleur), alerte de l'ancien numéro et du titulaire, délai de carence pendant lequel
 * les reversements restent retenus après le remplacement d'un numéro vérifié, plafonds d'envoi, journal de chaque changement.
 */
@Injectable()
export class PayoutAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsProvider,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private hash(phone: string, code: string): string {
    const master: string = this.config.get('PAYMENT_WEBHOOK_SECRET', { infer: true }) ?? this.config.get('JWT_REFRESH_SECRET', { infer: true });
    return createHmac('sha256', deriveKey(master, 'payout-account-code')).update(`payout:${phone}:${code}`).digest('hex');
  }

  /** Empreinte à clé du numéro (pas le numéro) : sert aux plafonds par numéro de destination sans stocker le numéro. */
  private phoneKey(phone: string): string {
    const master: string = this.config.get('PAYMENT_WEBHOOK_SECRET', { infer: true }) ?? this.config.get('JWT_REFRESH_SECRET', { infer: true });
    return createHmac('sha256', deriveKey(master, 'payout-account-phone')).update(phone).digest('hex').slice(0, 32);
  }

  async get(userId: string) {
    const a = await this.prisma.payoutAccount.findUnique({ where: { userId } });
    if (!a) return { configured: false, verified: false, method: null, phoneMasked: null };
    return { configured: true, verified: !!a.verifiedAt, method: a.method, phoneMasked: maskPhone(a.phone) };
  }

  /** Enregistre (ou change) le numéro de reversement : il redevient « non vérifié » jusqu'à saisie du code reçu par SMS. */
  async set(userId: string, dto: { method: PaymentMethod; phone: string }, now = new Date()) {
    if (!isValidPaymentPhone(dto.phone)) throw new BadRequestException('Numéro de téléphone invalide');
    const phone = dto.phone.replace(/[\s.-]/g, '');
    const existing = await this.prisma.payoutAccount.findUnique({ where: { userId } });
    if (existing && now.getTime() - existing.updatedAt.getTime() < RESEND_AFTER_MS) {
      throw new ConflictException('Un code vient d’être envoyé : patientez une minute avant de réessayer');
    }
    const phoneKey = this.phoneKey(phone);
    await this.assertSmsQuota(userId, phoneKey, now);
    const replacedVerified = !!existing?.verifiedAt && existing.phone !== phone;
    const holdHours = numberOr(this.config.get('PAYOUT_ACCOUNT_HOLD_HOURS', { infer: true }), DEFAULT_HOLD_HOURS);
    const holdUntil = replacedVerified ? new Date(now.getTime() + holdHours * 3_600_000) : existing?.holdUntil ?? null;
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const data = { method: dto.method, phone, verifiedAt: null, codeHash: this.hash(phone, code), codeExpiresAt: new Date(now.getTime() + CODE_TTL_MS), attempts: 0, holdUntil };
    await this.prisma.payoutAccount.upsert({ where: { userId }, update: data, create: { userId, ...data } });
    await this.audit.record(userId, 'PAYOUT_ACCOUNT_CHANGED', { type: 'User', id: userId }, { phoneMasked: maskPhone(phone), phoneKey, method: dto.method, replaced: !!existing });
    if (replacedVerified && existing) await this.warnOwner(userId, existing.phone);
    await this.sms.send(phone, `Covoiturage Bénin : code de vérification de votre numéro de reversement ${code}. Valable 10 minutes.`);
    return { configured: true, verified: false, method: dto.method, phoneMasked: maskPhone(phone) };
  }

  /** Plafonds par utilisateur et par numéro de destination sur 24 h, comptés dans le journal (première demande incluse). */
  private async assertSmsQuota(userId: string, phoneKey: string, now: Date) {
    const since = new Date(now.getTime() - DAY_MS);
    const [byUser, byNumber] = await Promise.all([
      this.prisma.auditLog.count({ where: { action: 'PAYOUT_ACCOUNT_CHANGED', actorId: userId, createdAt: { gte: since } } }),
      this.prisma.auditLog.count({ where: { action: 'PAYOUT_ACCOUNT_CHANGED', createdAt: { gte: since }, metadata: { path: ['phoneKey'], equals: phoneKey } } }),
    ]);
    if (byUser >= MAX_CODES_PER_USER_PER_DAY || byNumber >= MAX_CODES_PER_NUMBER_PER_DAY) {
      throw new ConflictException('Trop de demandes de code aujourd’hui : réessayez demain');
    }
  }

  /** Le numéro remplacé et le titulaire sont prévenus (SMS à l'ancien numéro vérifié, notification au titulaire). */
  private async warnOwner(userId: string, previousPhone: string) {
    await this.notifications.enqueue(userId, 'PAYOUT_ACCOUNT_CHANGED', {}, `payout-account-changed:${userId}:${Date.now()}`);
    try {
      await this.sms.send(previousPhone, 'Covoiturage Bénin : votre numéro de reversement va être remplacé. Si ce n’est pas vous, contactez le support : vos reversements sont retenus pendant le délai de sécurité.');
    } catch {
      // L'alerte à l'ancien numéro est un plus : la notification au titulaire est déjà en file.
    }
  }

  async verify(userId: string, code: string, now = new Date()) {
    const a = await this.prisma.payoutAccount.findUnique({ where: { userId } });
    if (!a) throw new NotFoundException('Aucun numéro de reversement enregistré');
    if (a.verifiedAt) return { configured: true, verified: true, method: a.method, phoneMasked: maskPhone(a.phone) };
    if (!a.codeHash || !a.codeExpiresAt || a.codeExpiresAt <= now) throw new BadRequestException('Code expiré : enregistrez de nouveau votre numéro');
    if (a.attempts >= MAX_ATTEMPTS) throw new BadRequestException('Trop d’essais : enregistrez de nouveau votre numéro');
    // Le compteur est incrémenté AVANT la comparaison : des essais simultanés ne contournent pas la limite.
    const claimed = await this.prisma.payoutAccount.updateMany({ where: { id: a.id, attempts: a.attempts }, data: { attempts: { increment: 1 } } });
    if (claimed.count !== 1) throw new ConflictException('Réessayez dans un instant');
    const given = Buffer.from(this.hash(a.phone, code));
    const expected = Buffer.from(a.codeHash);
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) throw new BadRequestException('Code incorrect');
    await this.prisma.payoutAccount.update({ where: { id: a.id }, data: { verifiedAt: now, codeHash: null, codeExpiresAt: null } });
    await this.audit.record(userId, 'PAYOUT_ACCOUNT_VERIFIED', { type: 'User', id: userId }, { phoneMasked: maskPhone(a.phone) });
    return { configured: true, verified: true, method: a.method, phoneMasked: maskPhone(a.phone) };
  }
}
