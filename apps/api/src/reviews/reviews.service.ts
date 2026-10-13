import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { REVIEW_WINDOW_MS } from '../bookings/booking-rules';
import { normalizeBody } from '../messaging/messages';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { CreateReviewDto, CreateTripReviewDto } from './reviews.dto';

const DAY_MS = 86_400_000;
const RECENT_COMMENTS = 5;
export const MAX_RATINGS_PAGE = 50;

@Injectable()
export class ReviewsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Optional() private readonly settings?: SettingsService,
  ) {}

  async create(userId: string, bookingId: string, dto: CreateReviewDto, now = new Date()) {
    const booking = await this.prisma.booking.findUnique({ where: { id: bookingId }, include: { trip: { select: { driverId: true } } } });
    if (!booking) throw new NotFoundException();
    const isPassenger = booking.passengerId === userId;
    const isDriver = booking.trip.driverId === userId;
    if (!isPassenger && !isDriver) throw new NotFoundException();

    // Une évaluation n'est possible qu'après un trajet réellement effectué, pendant la fenêtre configurée (7 jours par défaut).
    if (!booking.completedAt) throw new ConflictException("Le trajet n'est pas terminé");
    const windowMs = this.settings ? (await this.settings.reviewWindowDays()) * DAY_MS : REVIEW_WINDOW_MS;
    if (now.getTime() - booking.completedAt.getTime() > windowMs) throw new ConflictException("Le délai d'évaluation est dépassé");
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
          commitment: dto.commitment,
          tripQuality: dto.tripQuality,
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

  /**
   * Évaluation déposée depuis le trajet : la réservation concernée est déduite. Un passager évalue le conducteur
   * de SA réservation terminée ; le conducteur doit préciser le passager s'il y en a plusieurs.
   */
  async createForTrip(userId: string, tripId: string, dto: CreateTripReviewDto, now = new Date()) {
    const { passengerId, ...review } = dto;
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId }, select: { driverId: true } });
    if (!trip) throw new NotFoundException();
    const isDriver = trip.driverId === userId;
    const bookings = await this.prisma.booking.findMany({
      where: isDriver
        ? { tripId, completedAt: { not: null }, ...(passengerId ? { passengerId } : {}) }
        : { tripId, passengerId: userId },
      select: { id: true, completedAt: true },
      take: 2,
    });
    if (!isDriver && !bookings.length) throw new NotFoundException(); // ni conducteur ni passager de ce trajet
    if (!bookings.length) throw new ConflictException("Aucun passager n'a terminé ce trajet");
    if (bookings.length > 1) throw new BadRequestException('Plusieurs passagers : précisez passengerId');
    return this.create(userId, bookings[0].id, review, now);
  }

  // ---------------------------------------------------------- notes d'un utilisateur

  /** Liste paginée des évaluations reçues ; un commentaire n'est montré qu'une fois modéré. */
  async listForUser(targetId: string, take = 20, skip = 0) {
    await this.assertActiveUser(targetId);
    const page = { take: Math.min(Math.max(take, 1), MAX_RATINGS_PAGE), skip: Math.max(skip, 0) };
    const [rows, total] = await Promise.all([
      this.prisma.review.findMany({
        where: { targetId },
        orderBy: { createdAt: 'desc' },
        ...page,
        select: {
          id: true, rating: true, punctuality: true, respect: true, communication: true, driving: true, commitment: true,
          tripQuality: true, comment: true, moderated: true, createdAt: true,
          author: { select: { firstName: true } },
          booking: { select: { trip: { select: { driverId: true } } } },
        },
      }),
      this.prisma.review.count({ where: { targetId } }),
    ]);
    const items = rows.map(({ comment, moderated, author, booking, ...r }) => ({
      ...r,
      comment: moderated ? comment : null,
      authorFirstName: author.firstName,
      fromRole: booking.trip.driverId === targetId ? 'PASSENGER' : 'DRIVER',
    }));
    return { total, ...page, items };
  }

  /** Résumé : moyenne, nombre, répartition 1 à 5, moyennes par critère et derniers commentaires modérés. */
  async summary(targetId: string) {
    await this.assertActiveUser(targetId);
    const [agg, groups, comments] = await Promise.all([
      this.prisma.review.aggregate({
        where: { targetId },
        _avg: { rating: true, punctuality: true, respect: true, communication: true, driving: true, commitment: true, tripQuality: true },
        _count: true,
      }),
      this.prisma.review.groupBy({ by: ['rating'], where: { targetId }, _count: true }),
      this.prisma.review.findMany({
        where: { targetId, moderated: true, comment: { not: null } },
        orderBy: { createdAt: 'desc' },
        take: RECENT_COMMENTS,
        select: { rating: true, comment: true, createdAt: true },
      }),
    ]);
    const distribution: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const g of groups) distribution[g.rating as 1 | 2 | 3 | 4 | 5] = g._count;
    const { rating, ...criteria } = agg._avg;
    return { average: rating, count: agg._count, distribution, criteria, recentComments: comments };
  }

  private async assertActiveUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { status: true } });
    if (!user || user.status !== 'ACTIVE') throw new NotFoundException();
  }

  /**
   * Contestation par la personne évaluée : une seule fois, le commentaire est masqué en attendant la
   * décision et le dossier rejoint la file de la modération.
   */
  async dispute(userId: string, reviewId: string, reason: string) {
    const review = await this.prisma.review.findUnique({ where: { id: reviewId }, select: { targetId: true, authorId: true } });
    if (!review || review.targetId !== userId) throw new NotFoundException();
    await this.prisma.$transaction(async (tx) => {
      // Garde atomique : deux contestations simultanées ne passent pas.
      const res = await tx.review.updateMany({
        where: { id: reviewId, targetId: userId, disputedAt: null },
        data: { disputedAt: new Date(), disputeReason: reason, moderated: false },
      });
      if (res.count !== 1) throw new ConflictException('Cette évaluation a déjà été contestée');
      await tx.report.create({ data: { authorId: userId, targetId: review.authorId, reason: `REVIEW:${reviewId}`, details: reason } });
    });
    await this.audit.record(userId, 'REVIEW_DISPUTED', { type: 'Review', id: reviewId });
    return { disputed: true };
  }

  /** Suppression d'une évaluation abusive : elle disparaît des moyennes ; le motif est conservé dans l'audit. */
  async adminRemove(adminId: string, reviewId: string, reason: string) {
    const review = await this.prisma.review.findUnique({ where: { id: reviewId } });
    if (!review) throw new NotFoundException();
    await this.prisma.$transaction([
      this.prisma.review.delete({ where: { id: reviewId } }),
      this.prisma.report.updateMany({
        where: { reason: `REVIEW:${reviewId}`, status: { in: ['OPEN', 'IN_REVIEW', 'WAITING_DETAILS'] } },
        data: { status: 'RESOLVED', resolution: `Évaluation supprimée : ${reason}`, handledBy: adminId, handledAt: new Date() },
      }),
    ]);
    await this.audit.record(adminId, 'REVIEW_DELETED', { type: 'Review', id: reviewId }, {
      reason, authorId: review.authorId, targetId: review.targetId, rating: review.rating,
    });
    return { deleted: true };
  }

  /** Réputation publique : seules des informations agrégées et des commentaires modérés sont exposées. */
  async reputation(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, firstName: true, status: true, createdAt: true } });
    if (!user || user.status !== 'ACTIVE') throw new NotFoundException();

    const [agg, comments, tripsAsDriver, tripsAsPassenger, driverBookings, driverCancelled, lateCancels] = await Promise.all([
      this.prisma.review.aggregate({
        where: { targetId: userId },
        _avg: { rating: true, punctuality: true, respect: true, communication: true, driving: true, commitment: true, tripQuality: true },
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
        commitment: agg._avg.commitment,
        tripQuality: agg._avg.tripQuality,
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
      select: { id: true, rating: true, comment: true, authorId: true, targetId: true, createdAt: true, disputedAt: true, disputeReason: true },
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
