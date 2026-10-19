import { Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { Notification, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { SmsProvider } from '../sms/sms.provider';
import { EmailProvider } from './email.provider';
import { isEmailConfirmed } from './email-confirmation';
import { isAlwaysDelivered, isMuted, quietEnd } from './notification-rules';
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
  for (const key of ['bookingId', 'tripId', 'paymentId'] as const) if (typeof p[key] === 'string') data[key] = p[key] as string;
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
    @Optional() private readonly email?: EmailProvider,
  ) {}

  /**
   * Met une notification en file : une ligne PUSH (envoi push, SMS de secours) et une ligne IN_APP (centre de
   * notifications, visible tout de suite), plus une ligne EMAIL si la personne a activé ce canal et renseigné une adresse.
   * Un type désactivé par la personne (jamais un événement critique) ne produit rien.
   * Avec une clé de déduplication, un même événement relancé ne produit jamais de doublon.
   */
  async enqueue(userId: string, type: string, payload: Prisma.InputJsonObject = {}, dedupeKey?: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { email: true, preferences: true, notificationEmail: { select: { emailHash: true, verifiedAt: true } } } });
    if (isMuted(type, user?.preferences?.mutedTypes, payload)) return;

    const id = randomUUID();
    const key = (suffix: string) => (dedupeKey ? `${dedupeKey}:${suffix}` : `${suffix}:${id}`);
    const rows: Prisma.NotificationCreateManyInput[] = [
      { id, userId, channel: 'PUSH', type, payload, dedupeKey },
      { userId, channel: 'IN_APP', type, payload, dedupeKey: key('inapp'), status: 'SENT' },
    ];
    if (user?.preferences?.allowEmail && isEmailConfirmed(user.notificationEmail, user.email)) rows.push({ userId, channel: 'EMAIL', type, payload, dedupeKey: key('email') });
    await this.prisma.notification.createMany({ data: rows, skipDuplicates: true });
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

  async deliver(n: Notification, now = new Date()): Promise<void> {
    try {
      const user = await this.prisma.user.findUnique({
        where: { id: n.userId },
        select: { phone: true, email: true, status: true, preferences: true, notificationEmail: { select: { emailHash: true, verifiedAt: true } }, deviceTokens: { select: { token: true } } },
      });
      if (!user || user.status !== 'ACTIVE') return this.mark(n.id, 'SENT');

      const payload = (n.payload ?? {}) as Record<string, unknown>;
      const prefs = user.preferences ?? { allowPush: true, allowSms: true, allowEmail: false, mutedTypes: [], quietStartHour: null, quietEndHour: null };
      if (isMuted(n.type, prefs.mutedTypes, payload)) return this.mark(n.id, 'SENT');
      const message = render(n.type, payload);

      if (n.channel === 'EMAIL') {
        if (prefs.allowEmail && isEmailConfirmed(user.notificationEmail, user.email) && this.email && user.email) await this.email.send(user.email, message.title, message.body);
        return this.mark(n.id, 'SENT');
      }
      if (n.channel === 'IN_APP') return this.mark(n.id, 'SENT');

      // Filet pour les lignes créées hors de `enqueue` : le centre de notifications reçoit toujours l'événement.
      if (n.channel === 'PUSH') await this.ensureInApp(n);

      // Plage silencieuse : push et SMS non critiques sont retenus jusqu'à la fin de la plage (l'essai n'est pas compté).
      const until = isAlwaysDelivered(n.type, payload) ? null : quietEnd(now, { startHour: prefs.quietStartHour, endHour: prefs.quietEndHour });
      if (until) {
        await this.prisma.notification.updateMany({ where: { id: n.id }, data: { lockedUntil: until, attempts: { decrement: 1 } } });
        return;
      }

      if (n.channel === 'SMS') {
        if (!prefs.allowSms) return this.mark(n.id, 'SENT');
        await this.sms.send(user.phone, toSms(message));
        return this.mark(n.id, 'SENT');
      }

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

  /** Crée la ligne du centre de notifications si `enqueue` n'en a pas créé (même clé : jamais de doublon). */
  private async ensureInApp(n: Notification) {
    await this.prisma.notification.createMany({
      data: [
        {
          userId: n.userId,
          channel: 'IN_APP',
          type: n.type,
          payload: n.payload as Prisma.InputJsonObject,
          dedupeKey: n.dedupeKey ? `${n.dedupeKey}:inapp` : `inapp:${n.id}`,
          status: 'SENT',
          createdAt: n.createdAt,
        },
      ],
      skipDuplicates: true,
    });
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
