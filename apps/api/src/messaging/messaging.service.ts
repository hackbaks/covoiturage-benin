import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_RAW_BODY_LENGTH, isPredefinedKey } from './chat-input';
import { MAX_BODY_LENGTH, MAX_MESSAGES_PER_MINUTE, PREDEFINED_MESSAGES, PredefinedKey, isChatOpen, normalizeBody } from './messages';

export interface SendInput {
  body?: string;
  predefinedKey?: string;
}

@Injectable()
export class MessagingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Renvoie la réservation si l'utilisateur en est le passager ou le conducteur ; 404 sinon (sans rien révéler). */
  async assertParticipant(userId: string, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      include: { trip: { select: { driverId: true, status: true } } },
    });
    if (!booking || (booking.passengerId !== userId && booking.trip.driverId !== userId)) throw new NotFoundException();
    return { booking, otherId: booking.passengerId === userId ? booking.trip.driverId : booking.passengerId };
  }

  async send(userId: string, bookingId: string, input: SendInput, now = new Date()) {
    const { booking, otherId } = await this.assertParticipant(userId, bookingId);
    if (!isChatOpen(booking, booking.trip, now)) throw new ConflictException('La messagerie est fermée pour cette réservation');

    const blocked = await this.prisma.block.count({
      where: { OR: [{ blockerId: userId, blockedId: otherId }, { blockerId: otherId, blockedId: userId }] },
    });
    if (blocked) throw new ForbiddenException('Vous ne pouvez pas échanger avec cet utilisateur');

    let body: string;
    let predefinedKey: string | null = null;
    if (input.predefinedKey) {
      if (!isPredefinedKey(input.predefinedKey)) throw new BadRequestException('Message prédéfini inconnu');
      predefinedKey = input.predefinedKey;
      body = PREDEFINED_MESSAGES[input.predefinedKey as PredefinedKey];
    } else {
      if (input.body !== undefined && typeof input.body !== 'string') throw new BadRequestException('Message vide');
      body = normalizeBody((input.body ?? '').slice(0, MAX_RAW_BODY_LENGTH + 1));
      if (!body) throw new BadRequestException('Message vide');
      if (body.length > MAX_BODY_LENGTH) throw new BadRequestException(`Message trop long (${MAX_BODY_LENGTH} caractères maximum)`);
    }

    const recent = await this.prisma.message.count({
      where: { senderId: userId, bookingId, createdAt: { gte: new Date(now.getTime() - 60_000) } },
    });
    if (recent >= MAX_MESSAGES_PER_MINUTE) throw new HttpException('Trop de messages, patientez un instant', HttpStatus.TOO_MANY_REQUESTS);

    const message = await this.prisma.message.create({
      data: { bookingId, senderId: userId, body, predefinedKey },
      select: { id: true, bookingId: true, senderId: true, body: true, predefinedKey: true, createdAt: true },
    });
    // Au plus un push par tranche de 2 minutes et par conversation : pas de rafale de notifications.
    const bucket = Math.floor(now.getTime() / 120_000);
    await this.notifications.enqueue(otherId, 'NEW_MESSAGE', { bookingId, preview: body.slice(0, 80) }, `msg:${bookingId}:${otherId}:${bucket}`);
    return { message, recipientId: otherId };
  }

  async list(userId: string, bookingId: string, before?: Date, limit = 50) {
    await this.assertParticipant(userId, bookingId);
    const rows = await this.prisma.message.findMany({
      where: { bookingId, ...(before ? { createdAt: { lt: before } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
      select: { id: true, senderId: true, body: true, predefinedKey: true, createdAt: true },
    });
    return rows.reverse();
  }

  /** Signale un message reçu : il est marqué pour la modération et un signalement est ouvert. */
  async report(userId: string, messageId: string, reason: string) {
    const message = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!message) throw new NotFoundException();
    await this.assertParticipant(userId, message.bookingId);
    if (message.senderId === userId) throw new BadRequestException('Vous ne pouvez pas signaler votre propre message');

    const existing = await this.prisma.report.count({ where: { authorId: userId, messageId } });
    if (!existing) {
      await this.prisma.$transaction([
        this.prisma.report.create({ data: { authorId: userId, targetId: message.senderId, messageId, reason } }),
        this.prisma.message.update({ where: { id: messageId }, data: { flagged: true } }),
      ]);
    }
    return { reported: true };
  }
}
