import { BadRequestException, HttpException, HttpStatus, Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { createHash, randomUUID } from 'crypto';
import { AuditService } from '../admin/audit.service';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { NotificationsService } from './notifications.service';

export const MAX_ADMIN_RECIPIENTS = 100;
const DEFAULT_STATS_DAYS = 30;

export interface Counts {
  sent: number;
  failed: number;
  queued: number;
}

function add(target: Counts, status: string, n: number) {
  if (status === 'SENT') target.sent += n;
  else if (status === 'FAILED') target.failed += n;
  else target.queued += n;
}

/** Envoi ciblé par l'équipe et statistiques d'envoi. */
@Injectable()
export class NotificationsAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    @Optional() private readonly settings?: SettingsService,
  ) {}

  /** Destinataires de SMS libres déjà servis aujourd'hui (jour UTC) par cet administrateur, d'après le journal d'audit. */
  private async smsSentToday(adminId: string): Promise<number> {
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    const rows = await this.prisma.auditLog.findMany({ where: { actorId: adminId, action: 'NOTIFICATION_SENT_ADMIN', createdAt: { gte: start } }, select: { metadata: true } });
    return rows.reduce((n, r) => {
      const m = (r.metadata ?? {}) as { channel?: string; recipients?: number };
      return m.channel === 'SMS' ? n + (m.recipients ?? 0) : n;
    }, 0);
  }

  /** Message ciblé de l'équipe vers des utilisateurs précis (jamais de diffusion générale). Journalisé. */
  async send(adminId: string, input: { userIds: string[]; title: string; body: string; channel?: string }) {
    const ids = [...new Set(input.userIds)];
    if (!ids.length || ids.length > MAX_ADMIN_RECIPIENTS) throw new BadRequestException(`Indiquez entre 1 et ${MAX_ADMIN_RECIPIENTS} destinataires`);
    const found = await this.prisma.user.findMany({ where: { id: { in: ids }, status: 'ACTIVE' }, select: { id: true } });
    if (found.length !== ids.length) throw new BadRequestException('Un ou plusieurs destinataires sont introuvables ou inactifs');

    const batch = randomUUID();
    const channel = input.channel === 'SMS' || input.channel === 'EMAIL' ? input.channel : null;
    if (channel === 'SMS' && this.settings) {
      // Un SMS libre coûte de l'argent et peut servir à harceler : plafond quotidien par administrateur.
      const max = await this.settings.maxAdminSmsPerDay();
      if ((await this.smsSentToday(adminId)) + found.length > max) throw new HttpException(`Plafond de ${max} SMS par jour atteint pour votre compte`, HttpStatus.TOO_MANY_REQUESTS);
    }
    for (const { id } of found) {
      const payload = { title: input.title, body: input.body };
      const key = `admin-message:${batch}:${id}`;
      if (channel) {
        // Canal explicite (SMS ou e-mail) : une ligne dans ce canal, plus la trace dans le centre de notifications.
        await this.prisma.notification.createMany({
          data: [
            { userId: id, channel, type: 'ADMIN_MESSAGE', payload, dedupeKey: `${key}:${channel}` },
            { userId: id, channel: 'IN_APP', type: 'ADMIN_MESSAGE', payload, dedupeKey: `${key}:inapp`, status: 'SENT' },
          ],
          skipDuplicates: true,
        });
      } else {
        await this.notifications.enqueue(id, 'ADMIN_MESSAGE', payload, key);
      }
    }
    await this.audit.record(adminId, 'NOTIFICATION_SENT_ADMIN', { type: 'Notification', id: batch }, {
      recipients: found.length, title: input.title, channel: channel ?? 'DEFAULT',
      // Le corps n'est pas conservé en entier : condensé (preuve du contenu envoyé) et début tronqué.
      bodyHash: createHash('sha256').update(input.body).digest('hex'), bodyPreview: input.body.slice(0, 40),
    });
    return { batchId: batch, recipients: found.length };
  }

  /** Envoyées / échouées / en attente, par canal et par type, sur la période. */
  async stats(q: { from?: Date; to?: Date }, now = new Date()) {
    const from = q.from ?? new Date(now.getTime() - DEFAULT_STATS_DAYS * 86_400_000);
    const to = q.to ?? now;
    if (from > to) throw new BadRequestException('La date de début doit précéder la date de fin');
    const where: Prisma.NotificationWhereInput = { createdAt: { gte: from, lte: to } };
    const [rowsByChannel, rowsByType] = await Promise.all([
      this.prisma.notification.groupBy({ by: ['channel', 'status'], where, _count: true }),
      this.prisma.notification.groupBy({ by: ['type', 'channel', 'status'], where, _count: true }),
    ]);
    const channels: Record<string, Counts> = {};
    for (const r of rowsByChannel) add((channels[r.channel] ??= { sent: 0, failed: 0, queued: 0 }), r.status, r._count);
    const types: Record<string, Record<string, Counts>> = {};
    for (const r of rowsByType) add(((types[r.type] ??= {})[r.channel] ??= { sent: 0, failed: 0, queued: 0 }), r.status, r._count);
    // Noms attendus par le back-office : total, par canal et par type (tous canaux confondus).
    const byType: Record<string, Counts> = {};
    for (const [type, perChannel] of Object.entries(types)) {
      const sum: Counts = { sent: 0, failed: 0, queued: 0 };
      for (const c of Object.values(perChannel)) {
        sum.sent += c.sent;
        sum.failed += c.failed;
        sum.queued += c.queued;
      }
      byType[type] = sum;
    }
    const total = Object.values(channels).reduce((n, c) => n + c.sent + c.failed + c.queued, 0);
    return { from, to, total, byChannel: channels, byType, channels, types };
  }
}
