import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'crypto';
import { AuditService } from '../admin/audit.service';
import type { Env } from '../config/env';
import { PrismaService } from '../prisma/prisma.service';
import { SmsProvider } from '../sms/sms.provider';
import { PaymentMethod } from './constants';
import { isValidPaymentPhone, maskPhone } from './phone';

const CODE_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = 60_000;

/**
 * Numéro de reversement dédié du conducteur. Les reversements ne partent que vers un numéro dont le titulaire a
 * prouvé la maîtrise en saisissant un code reçu par SMS sur ce numéro : un compte détourné ne suffit pas à rediriger
 * les fonds vers un autre téléphone sans que le code soit reçu, et chaque changement est journalisé.
 */
@Injectable()
export class PayoutAccountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sms: SmsProvider,
    private readonly audit: AuditService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private hash(phone: string, code: string): string {
    const key: string = this.config.get('PAYMENT_WEBHOOK_SECRET', { infer: true }) ?? this.config.get('JWT_REFRESH_SECRET', { infer: true });
    return createHmac('sha256', key).update(`payout:${phone}:${code}`).digest('hex');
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
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const data = { method: dto.method, phone, verifiedAt: null, codeHash: this.hash(phone, code), codeExpiresAt: new Date(now.getTime() + CODE_TTL_MS), attempts: 0 };
    await this.prisma.payoutAccount.upsert({ where: { userId }, update: data, create: { userId, ...data } });
    await this.audit.record(userId, 'PAYOUT_ACCOUNT_CHANGED', { type: 'User', id: userId }, { phoneMasked: maskPhone(phone), method: dto.method, replaced: !!existing });
    await this.sms.send(phone, `Covoiturage Bénin : code de vérification de votre numéro de reversement ${code}. Valable 10 minutes.`);
    return { configured: true, verified: false, method: dto.method, phoneMasked: maskPhone(phone) };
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
