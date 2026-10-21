import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Interval } from '@nestjs/schedule';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { refundBookingFunds } from '../payments/settlement-ops';
import type { Env } from '../config/env';

/** Tâches périodiques liées aux réservations. Idempotentes : sûres si plusieurs instances tournent. */
@Injectable()
export class BookingJobs {
  private readonly logger = new Logger(BookingJobs.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get enabled() {
    return this.config.get('JOBS_ENABLED', { infer: true });
  }

  @Interval(60_000)
  async expirePendingTick() {
    if (this.enabled) await this.expirePending().catch((e) => this.logger.error(e.message));
  }

  @Interval(60_000)
  async expireAwaitingPaymentTick() {
    if (this.enabled) await this.expireAwaitingPayment().catch((e) => this.logger.error(e.message));
  }

  @Interval(5 * 60_000)
  async remindersTick() {
    if (this.enabled) await this.sendReminders().catch((e) => this.logger.error(e.message));
  }

  @Interval(30 * 60_000)
  async closeStaleTripsTick() {
    if (this.enabled) await this.closeStaleTrips().catch((e) => this.logger.error(e.message));
  }

  /**
   * Un trajet jamais démarré 6 h après l'heure prévue est clôturé : il ne doit pas rester « programmé »
   * indéfiniment. Les demandes en attente expirent et les réservations acceptées sont annulées (par le système).
   */
  async closeStaleTrips(now = new Date()): Promise<number> {
    const limit = new Date(now.getTime() - 6 * 3_600_000);
    const stale = await this.prisma.trip.findMany({ where: { status: 'SCHEDULED', departureAt: { lt: limit } }, select: { id: true }, take: 200 });
    let closed = 0;
    for (const { id } of stale) {
      const res = await this.prisma.trip.updateMany({ where: { id, status: 'SCHEDULED' }, data: { status: 'CANCELLED', cancelledAt: now } });
      if (res.count !== 1) continue;
      closed++;
      const open = await this.prisma.booking.findMany({
        where: { tripId: id, status: { in: ['AWAITING_PAYMENT', 'PENDING', 'ACCEPTED'] } },
        select: { id: true, status: true },
      });
      for (const b of open) {
        // Fermeture et remboursement intégral des fonds en séquestre dans la même transaction.
        await this.prisma.$transaction(async (tx) => {
          const res = await tx.booking.updateMany({
            where: { id: b.id, status: b.status },
            data: b.status === 'ACCEPTED' ? { status: 'CANCELLED', cancelledBy: 'SYSTEM', decidedAt: now } : { status: 'EXPIRED', decidedAt: now },
          });
          if (res.count !== 1) return;
          await tx.bookingEvent.create({ data: { bookingId: b.id, type: 'TRIP_NOT_STARTED' } });
          await refundBookingFunds(tx, b.id, 'TRIP_NOT_STARTED', { now });
        });
      }
    }
    return closed;
  }

  /** Les demandes sans réponse à l'échéance passent à EXPIRED et le passager est prévenu. */
  async expirePending(now = new Date()): Promise<number> {
    const due = await this.prisma.booking.findMany({
      where: { status: 'PENDING', expiresAt: { lte: now } },
      select: { id: true, passengerId: true, tripId: true },
      take: 200,
    });
    let expired = 0;
    for (const b of due) {
      // La garde sur PENDING évite d'écraser une acceptation survenue entre-temps ; le remboursement intégral
      // du séquestre est mis en file dans la même transaction.
      const done = await this.prisma.$transaction(async (tx) => {
        const res = await tx.booking.updateMany({ where: { id: b.id, status: 'PENDING' }, data: { status: 'EXPIRED', decidedAt: now } });
        if (res.count !== 1) return false;
        await tx.bookingEvent.create({ data: { bookingId: b.id, type: 'EXPIRED' } });
        await refundBookingFunds(tx, b.id, 'BOOKING_EXPIRED', { now });
        return true;
      });
      if (done) {
        expired++;
        await this.notifications.enqueue(b.passengerId, 'BOOKING_EXPIRED', { bookingId: b.id, tripId: b.tripId }, `booking-expired:${b.id}`);
      }
    }
    return expired;
  }

  /**
   * Une réservation restée sans paiement à l'échéance (15 min) expire sans rien prélever. Si un paiement est en
   * cours de traitement (PENDING) ou déjà en séquestre, la réservation n'est pas touchée ici.
   */
  async expireAwaitingPayment(now = new Date()): Promise<number> {
    const due = await this.prisma.booking.findMany({
      where: { status: 'AWAITING_PAYMENT', expiresAt: { lte: now }, payments: { none: { status: { in: ['PENDING', 'HELD'] } } } },
      select: { id: true, passengerId: true, tripId: true },
      take: 200,
    });
    let expired = 0;
    for (const b of due) {
      const res = await this.prisma.booking.updateMany({ where: { id: b.id, status: 'AWAITING_PAYMENT' }, data: { status: 'EXPIRED', decidedAt: now } });
      if (res.count !== 1) continue;
      expired++;
      await this.prisma.bookingEvent.create({ data: { bookingId: b.id, type: 'PAYMENT_EXPIRED' } });
      await this.notifications.enqueue(b.passengerId, 'PAYMENT_EXPIRED', { bookingId: b.id, tripId: b.tripId }, `payment-expired:${b.id}`);
    }
    return expired;
  }

  /** Rappel au conducteur et aux passagers acceptés, entre 30 et 65 minutes avant le départ. */
  async sendReminders(now = new Date()): Promise<number> {
    const from = new Date(now.getTime() + 30 * 60_000);
    const to = new Date(now.getTime() + 65 * 60_000);
    const bookings = await this.prisma.booking.findMany({
      where: { status: 'ACCEPTED', trip: { status: 'SCHEDULED', departureAt: { gte: from, lte: to } } },
      select: { id: true, passengerId: true, pickupLabel: true, trip: { select: { id: true, driverId: true, originLabel: true, departureAt: true } } },
    });
    for (const b of bookings) {
      const minutes = Math.max(0, Math.round((b.trip.departureAt.getTime() - now.getTime()) / 60_000));
      const payload = { bookingId: b.id, tripId: b.trip.id, minutes, pickup: b.pickupLabel ?? b.trip.originLabel };
      await this.notifications.enqueue(b.passengerId, 'TRIP_REMINDER', payload, `reminder:${b.id}:passenger`);
      await this.notifications.enqueue(b.trip.driverId, 'TRIP_REMINDER', payload, `reminder:${b.id}:driver`);
    }
    return bookings.length;
  }
}
