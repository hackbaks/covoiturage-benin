import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { Notification, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { SmsProvider } from '../sms/sms.provider';
import { PushProvider } from './push.provider';
import { CRITICAL_TYPES, render, toSms } from './templates';
import type { Env } from '../config/env';

export const MAX_ATTEMPTS = 5;

/**
 * Données jointes à la notification push : le type et, quand ils existent, les identifiants qui permettent à
 * l'application d'ouvrir le bon écran. Jamais de contenu personnel (le texte visible est déjà dans le titre et le corps).
 */
export function pushData(type: string, payload: unknown): Record<string, string> {
  const data: Record<string, string> = { type };
  const p = (payload ?? {}) as Record<string, unknown>;
  for (const key of ['bookingId', 'tripId'] as const) if (typeof p[key] === 'string') data[key] = p[key] as string;
  return data;
}
/** Durée pendant laquelle une notification réservée n'est reprise par personne d'autre. */
const LEASE_SECONDS = 120;
/** Délai avant une nouvelle tentative après un échec : croît avec le nombre de tentatives. */
const retryDelayMs = (attempts: number) => Math.min(attempts * 30_000, 5 * 60_000);

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly push: PushProvider,
    private readonly sms: SmsProvider,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /**
   * Met une notification en file. Avec une clé de déduplication, un même événement relancé
   * (nouvelle tentative, tâche rejouée) ne produit jamais de doublon.
   */
  async enqueue(userId: string, type: string, payload: Prisma.InputJsonObject = {}, dedupeKey?: string) {
    await this.prisma.notification.createMany({
      data: [{ userId, channel: 'PUSH', type, payload, dedupeKey }],
      skipDuplicates: true,
    });
  }

  /** Envoi périodique de la file. Un seul lot à la fois par instance. */
  @Interval(10_000)
  async tick() {
    if (!this.config.get('JOBS_ENABLED', { infer: true }) || this.running) return;
    this.running = true;
    try {
      await this.dispatchBatch();
    } catch (e) {
      this.logger.error(`Envoi des notifications : ${(e as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  /**
   * Réserve un lot : `FOR UPDATE SKIP LOCKED` départage les réservations simultanées, et un bail
   * (`lockedUntil`) garde la notification réservée pendant tout l'envoi. Plusieurs instances de
   * l'API peuvent donc tourner sans jamais envoyer deux fois la même notification.
   * Les tentatives sont comptées à la réservation.
   */
  async dispatchBatch(limit = 50): Promise<number> {
    const claimed = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      UPDATE "Notification"
      SET attempts = attempts + 1, "lockedUntil" = (now() AT TIME ZONE 'UTC') + make_interval(secs => ${LEASE_SECONDS})
      WHERE id IN (
        SELECT id FROM "Notification"
        WHERE status = 'QUEUED' AND attempts < ${MAX_ATTEMPTS}
          AND ("lockedUntil" IS NULL OR "lockedUntil" < (now() AT TIME ZONE 'UTC'))
        ORDER BY "createdAt" LIMIT ${limit} FOR UPDATE SKIP LOCKED)
      RETURNING id`);
    if (!claimed.length) return 0;

    const rows = await this.prisma.notification.findMany({ where: { id: { in: claimed.map((c) => c.id) } } });
    for (const n of rows) await this.deliver(n);
    return rows.length;
  }

  async deliver(n: Notification): Promise<void> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: n.userId },
        select: { phone: true, status: true, preferences: true, deviceTokens: { select: { token: true } } },
      });
      if (!user || user.status !== 'ACTIVE') return this.mark(n.id, 'SENT');

      const message = render(n.type, (n.payload ?? {}) as Record<string, unknown>);
      const prefs = user.preferences ?? { allowPush: true, allowSms: true };

      if (n.channel === 'SMS') {
        if (!prefs.allowSms) return this.mark(n.id, 'SENT');
        await this.sms.send(user.phone, toSms(message));
        return this.mark(n.id, 'SENT');
      }
      if (n.channel === 'EMAIL') return this.mark(n.id, 'SENT'); // pas de canal e-mail au MVP

      const tokens = user.deviceTokens.map((t) => t.token);
      if (prefs.allowPush && tokens.length) {
        const res = await this.push.send(tokens, message.title, message.body, pushData(n.type, n.payload));
        if (res.invalidTokens.length) {
          await this.prisma.deviceToken.deleteMany({ where: { token: { in: res.invalidTokens } } });
        }
        if (res.delivered > 0) return this.mark(n.id, 'SENT');
      }
      // Push impossible (pas d'appareil, désactivé ou jetons invalides) : SMS de secours si événement critique.
      await this.fallbackToSms(n, prefs.allowSms);
    } catch (e) {
      this.logger.warn(`Notification ${n.id} (${n.type}) : ${(e as Error).message}`);
      if (n.attempts >= MAX_ATTEMPTS) {
        await this.fallbackToSms(n, true).catch(() => undefined);
        await this.mark(n.id, 'FAILED');
      } else {
        // Elle reste en file et sera reprise une fois le délai écoulé.
        await this.prisma.notification.updateMany({ where: { id: n.id }, data: { lockedUntil: new Date(Date.now() + retryDelayMs(n.attempts)) } });
      }
    }
  }

  private async fallbackToSms(n: Notification, allowed: boolean) {
    if (allowed && CRITICAL_TYPES.has(n.type)) {
      await this.prisma.notification.createMany({
        data: [
          {
            userId: n.userId,
            channel: 'SMS',
            type: n.type,
            payload: n.payload as Prisma.InputJsonObject,
            dedupeKey: n.dedupeKey ? `${n.dedupeKey}:sms` : `sms-fallback:${n.id}`,
          },
        ],
        skipDuplicates: true,
      });
    }
    await this.mark(n.id, 'SENT');
  }

  /** `updateMany` : ne lève pas d'erreur si la ligne a disparu entre-temps (compte supprimé en cours d'envoi). */
  private mark(id: string, status: 'SENT' | 'FAILED') {
    return this.prisma.notification.updateMany({ where: { id }, data: { status } }).then(() => undefined);
  }
}
