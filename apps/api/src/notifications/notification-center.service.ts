import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { isAlwaysDelivered, mutableTypes, validateQuietHours } from './notification-rules';
import { TEMPLATE_TYPES, render } from './templates';

/** Historique du centre de notifications : 30 jours (spécification 11.3). */
export const CENTER_DAYS = 30;
const DAY_MS = 86_400_000;
export const MAX_CENTER_PAGE = 50;
const DEFAULT_PAGE = 20;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export type CenterFilter = 'all' | 'unread' | 'read' | 'archived';

export interface PreferencesInput {
  allowPush?: boolean;
  allowSms?: boolean;
  allowEmail?: boolean;
  mutedTypes?: string[];
  quietStartHour?: number | null;
  quietEndHour?: number | null;
  email?: string | null;
}

/** Centre de notifications (lecture, archivage, suppression) et préférences de l'utilisateur. */
@Injectable()
export class NotificationCenterService {
  constructor(private readonly prisma: PrismaService) {}

  private since(now: Date) {
    return new Date(now.getTime() - CENTER_DAYS * DAY_MS);
  }

  private where(userId: string, filter: CenterFilter, now: Date): Prisma.NotificationWhereInput {
    const base: Prisma.NotificationWhereInput = { userId, channel: 'IN_APP', createdAt: { gte: this.since(now) } };
    if (filter === 'archived') return { ...base, archivedAt: { not: null } };
    if (filter === 'unread') return { ...base, archivedAt: null, readAt: null };
    if (filter === 'read') return { ...base, archivedAt: null, readAt: { not: null } };
    return { ...base, archivedAt: null };
  }

  async list(userId: string, q: { filter?: CenterFilter; take?: number; skip?: number }, now = new Date()) {
    const take = Math.min(Math.max(q.take ?? DEFAULT_PAGE, 1), MAX_CENTER_PAGE);
    const skip = Math.max(q.skip ?? 0, 0);
    const where = this.where(userId, q.filter ?? 'all', now);
    const [rows, total, unread] = await Promise.all([
      this.prisma.notification.findMany({ where, orderBy: { createdAt: 'desc' }, take, skip }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({ where: this.where(userId, 'unread', now) }),
    ]);
    const items = rows.map((n) => {
      const payload = (n.payload ?? {}) as Record<string, unknown>;
      const { title, body } = render(n.type, payload);
      return { id: n.id, type: n.type, title, body, data: payload, readAt: n.readAt, archivedAt: n.archivedAt, createdAt: n.createdAt };
    });
    return { total, unread, take, skip, items };
  }

  /** Les mises à jour ne touchent que les lignes du centre de l'utilisateur : une autre personne reçoit « introuvable ». */
  private async mine(userId: string, id: string, data: Prisma.NotificationUpdateManyMutationInput) {
    const res = await this.prisma.notification.updateMany({ where: { id, userId, channel: 'IN_APP' }, data });
    if (res.count !== 1) throw new NotFoundException('Notification introuvable');
  }

  async markRead(userId: string, id: string, now = new Date()) {
    await this.mine(userId, id, { readAt: now });
    return { id, read: true };
  }

  async markUnread(userId: string, id: string) {
    await this.mine(userId, id, { readAt: null });
    return { id, read: false };
  }

  async readAll(userId: string, now = new Date()) {
    const res = await this.prisma.notification.updateMany({ where: this.where(userId, 'unread', now), data: { readAt: now } });
    return { updated: res.count };
  }

  async archive(userId: string, id: string, now = new Date()) {
    await this.mine(userId, id, { archivedAt: now });
    return { id, archived: true };
  }

  async remove(userId: string, id: string) {
    const res = await this.prisma.notification.deleteMany({ where: { id, userId, channel: 'IN_APP' } });
    if (res.count !== 1) throw new NotFoundException('Notification introuvable');
    return { id, deleted: true };
  }

  // ------------------------------------------------------------ préférences

  async preferences(userId: string) {
    const [prefs, user] = await Promise.all([
      this.prisma.userPreference.findUnique({ where: { userId } }),
      this.prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    ]);
    return {
      allowPush: prefs?.allowPush ?? true,
      allowSms: prefs?.allowSms ?? true,
      allowEmail: prefs?.allowEmail ?? false,
      mutedTypes: prefs?.mutedTypes ?? [],
      quietStartHour: prefs?.quietStartHour ?? null,
      quietEndHour: prefs?.quietEndHour ?? null,
      email: user?.email ?? null,
      timezone: 'Africa/Porto-Novo (UTC+1)',
      mutableTypes: mutableTypes(),
      alwaysDeliveredTypes: TEMPLATE_TYPES.filter((t) => isAlwaysDelivered(t)),
    };
  }

  /** Mise à jour partielle : seuls les champs fournis changent. Les événements critiques ne peuvent pas être désactivés. */
  async updatePreferences(userId: string, input: PreferencesInput) {
    const current = await this.preferences(userId);
    const next = {
      allowPush: input.allowPush ?? current.allowPush,
      allowSms: input.allowSms ?? current.allowSms,
      allowEmail: input.allowEmail ?? current.allowEmail,
      mutedTypes: [...new Set(input.mutedTypes ?? current.mutedTypes)],
      quietStartHour: input.quietStartHour === undefined ? current.quietStartHour : input.quietStartHour,
      quietEndHour: input.quietEndHour === undefined ? current.quietEndHour : input.quietEndHour,
    };
    const email = input.email === undefined ? current.email : input.email?.trim() || null;

    const hoursError = validateQuietHours(next.quietStartHour, next.quietEndHour);
    if (hoursError) throw new BadRequestException(hoursError);
    const allowed = new Set(mutableTypes());
    const refused = next.mutedTypes.filter((t) => !allowed.has(t));
    if (refused.length) {
      throw new BadRequestException(
        `Types non désactivables ou inconnus : ${refused.join(', ')} (paiement, remboursement, trajet imminent, urgence et annulation par le conducteur sont toujours envoyés)`,
      );
    }
    if (email !== null && !EMAIL_PATTERN.test(email)) throw new BadRequestException('Adresse e-mail invalide');
    if (next.allowEmail && !email) throw new BadRequestException('Renseignez une adresse e-mail pour activer ce canal');

    await this.prisma.$transaction([
      this.prisma.userPreference.upsert({ where: { userId }, update: next, create: { userId, ...next } }),
      this.prisma.user.update({ where: { id: userId }, data: { email } }),
    ]);
    return this.preferences(userId);
  }
}
