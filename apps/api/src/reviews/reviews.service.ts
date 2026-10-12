import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { REVIEW_WINDOW_MS } from '../bookings/booking-rules';
import { normalizeBody } from '../messaging/messages';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReviewDto } from './reviews.dto';

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async create(userId: string, bookingId: string, dto: CreateReviewDto, now = new Date()) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { trip: { select: { driverId: true } } } });
    if (!booking) throw new NotFoundException();
    const isPassenger = booking.passengerId === userId;
    const isDriver = booking.trip.driverId === userId;
    if (!isPassenger && !isDriver) throw new NotFoundException();

    // Une évaluation n'est possible qu'après un trajet réellement effectué, et pendant 7 jours.
    if (!booking.completedAt) throw new ConflictException("Le trajet n'est pas terminé");
    if (now.getTime() - booking.completedAt.getTime() > REVIEW_WINDOW_MS) throw new ConflictException("Le délai d'évaluation est dépassé");
    if (isDriver && dto.driving !== undefined) throw new BadRequestException('Le critère « conduite » ne concerne que le conducteur');

    const targetId = isPassenger ? booking.trip.driverId : booking.passengerId;
    try {
      return await this.prisma.review.create({
        data: {
          bookingId,
          authorId: userId,
          targetId,
          rating: dto.rating,
          punctuality: dto.punctuality,
          respect: dto.respect,
          communication: dto.communication,
          driving: dto.driving,
          comment: dto.comment ? normalizeBody(dto.comment) || null : null,
          moderated: false, // un commentaire n'est visible qu'après modération
        },
        select: { id: true, rating: true, createdAt: true },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') throw new ConflictException('Vous avez déjà évalué ce trajet');
      throw e;
    }
  }

  /** Réputation publique : seules des informations agrégées et des commentaires modérés sont exposées. */
  async reputation(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, firstName: true, status: true, createdAt: true } });
    if (!user || user.status !== 'ACTIVE') throw new NotFoundException();

    const [agg, comments, tripsAsDriver, tripsAsPassenger, driverBookings, driverCancelled, lateCancels] = await Promise.all([
      this.prisma.review.aggregate({
        where: { targetId: userId },
        _avg: { rating: true, punctuality: true, respect: true, communication: true, driving: true },
        _count: true,
      }),
      this.prisma.review.findMany({
        where: { targetId: userId, moderated: true, comment: { not: null } },
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { rating: true, comment: true, createdAt: true },
      }),
      this.prisma.trip.count({ where: { driverId: userId, status: 'COMPLETED' } }),
      this.prisma.booking.count({ where: { passengerId: userId, completedAt: { not: null } } }),
      this.prisma.booking.count({ where: { trip: { driverId: userId }, status: { in: ['ACCEPTED', 'CANCELLED'] } } }),
      this.prisma.booking.count({ where: { trip: { driverId: userId }, cancelledBy: 'DRIVER' } }),
      this.prisma.bookingEvent.count({ where: { type: 'LATE_CANCEL', actorId: userId } }),
    ]);

    return {
      id: user.id,
      firstName: user.firstName,
      memberSince: user.createdAt,
      rating: agg._avg.rating,
      ratingCount: agg._count,
      criteria: {
        punctuality: agg._avg.punctuality,
        respect: agg._avg.respect,
        communication: agg._avg.communication,
        driving: agg._avg.driving,
      },
      completedTripsAsDriver: tripsAsDriver,
      completedTripsAsPassenger: tripsAsPassenger,
      driverCancellationRate: driverBookings ? driverCancelled / driverBookings : 0,
      lateCancellations: lateCancels,
      comments,
    };
  }

  // ------------------------------------------------------------- modération

  pendingComments() {
    return this.prisma.review.findMany({
      where: { moderated: false, comment: { not: null } },
      orderBy: { createdAt: 'asc' },
      take: 100,
      select: { id: true, rating: true, comment: true, authorId: true, targetId: true, createdAt: true },
    });
  }

  async moderate(adminId: string, reviewId: string, approve: boolean) {
    const review = await this.prisma.review.findUnique({ where: { id: reviewId }, select: { id: true } });
    if (!review) throw new NotFoundException();
    // Refusé : le commentaire est supprimé, la note chiffrée est conservée.
    await this.prisma.review.update({ where: { id: reviewId }, data: approve ? { moderated: true } : { moderated: true, comment: null } });
    await this.audit.record(adminId, approve ? 'REVIEW_APPROVED' : 'REVIEW_REJECTED', { type: 'Review', id: reviewId });
    return { moderated: true, approved: approve };
  }

  /** La personne évaluée peut contester un commentaire : il retourne en modération. */
  async report(userId: string, reviewId: string, reason: string) {
    const review = await this.prisma.review.findUnique({ where: { id: reviewId } });
    if (!review || review.targetId !== userId) throw new NotFoundException();
    const existing = await this.prisma.report.count({ where: { authorId: userId, reason: { startsWith: `REVIEW:${reviewId}` } } });
    if (!existing) {
      await this.prisma.$transaction([
        this.prisma.report.create({ data: { authorId: userId, targetId: review.authorId, reason: `REVIEW:${reviewId}`, details: reason } }),
        this.prisma.review.update({ where: { id: reviewId }, data: { moderated: false } }),
      ]);
    }
    return { reported: true };
  }
}
