import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { BookingsService } from '../bookings/bookings.service';
import { PrismaService } from '../prisma/prisma.service';
import { TripsService } from '../trips/trips.service';
import { AuditService } from './audit.service';
import { maskPhoneForStaff } from './phone-mask';

const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly trips: TripsService,
    private readonly bookings: BookingsService,
  ) {}

  /** Identité et rôle de l'administrateur connecté : sert à adapter le menu du back-office. */
  async currentAdmin(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { id: true, firstName: true, lastName: true, adminRole: { select: { role: true } } } });
    return { id: user.id, firstName: user.firstName, lastName: user.lastName, role: user.adminRole!.role };
  }

  async list(q: { search?: string; status?: 'ACTIVE' | 'SUSPENDED' | 'DELETED'; take?: number; skip?: number }) {
    const search = q.search?.trim();
    const where: Prisma.UserWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(search
        ? { OR: [{ phone: { contains: search } }, { firstName: { contains: search, mode: 'insensitive' } }, { lastName: { contains: search, mode: 'insensitive' } }] }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where, orderBy: { createdAt: 'desc' }, take: clamp(q.take ?? 50, 1, 100), skip: Math.max(q.skip ?? 0, 0),
        select: { id: true, phone: true, firstName: true, lastName: true, status: true, createdAt: true, driver: { select: { verificationStatus: true, suspended: true } } },
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: items.map((u) => ({ ...u, phone: maskPhoneForStaff(u.phone) })), total };
  }

  /** Dossier d'un utilisateur pour le support : activité, signalements reçus et émis. Aucune pièce d'identité ici. */
  async detail(adminId: string, userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, phone: true, firstName: true, lastName: true, district: true, status: true, consentAt: true, createdAt: true,
        driver: { select: { verificationStatus: true, suspended: true, rejectionReason: true } },
        adminRole: { select: { role: true } },
      },
    });
    if (!user) throw new NotFoundException();
    const [tripsAsDriver, bookingsAsPassenger, reportsAgainst, reportsMade, flags, reviews] = await Promise.all([
      this.prisma.trip.count({ where: { driverId: userId } }),
      this.prisma.booking.count({ where: { passengerId: userId } }),
      this.prisma.report.findMany({ where: { targetId: userId }, orderBy: { createdAt: 'desc' }, take: 20, select: { id: true, reason: true, status: true, createdAt: true } }),
      this.prisma.report.count({ where: { authorId: userId } }),
      this.prisma.abuseFlag.findMany({ where: { userId }, orderBy: { createdAt: 'desc' }, take: 10, select: { id: true, kind: true, status: true, day: true } }),
      this.prisma.review.aggregate({ where: { targetId: userId }, _avg: { rating: true }, _count: true }),
    ]);
    await this.audit.record(adminId, 'USER_VIEWED', { type: 'User', id: userId });
    return { ...user, phone: maskPhoneForStaff(user.phone), tripsAsDriver, bookingsAsPassenger, reportsAgainst, reportsMade, flags, rating: reviews._avg.rating, ratingCount: reviews._count };
  }

  /** Affiche le numéro complet d'une personne : motif obligatoire, chaque révélation est journalisée (spécification 14.7). */
  async revealPhone(adminId: string, userId: string, reason: string) {
    const text = reason?.trim() ?? '';
    if (text.length < 5) throw new BadRequestException('Un motif de 5 caractères au moins est obligatoire');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { phone: true, status: true } });
    if (!user || user.status === 'DELETED') throw new NotFoundException();
    await this.audit.record(adminId, 'USER_PHONE_REVEALED', { type: 'User', id: userId }, { reason: text });
    return { userId, phone: user.phone };
  }

  /**
   * Suspension / réactivation. Effet immédiat : les sessions sont révoquées et le compte est refusé
   * par le contrôle d'accès. Les trajets et réservations à venir sont annulés, les participants prévenus.
   */
  async setSuspended(adminId: string, userId: string, suspended: boolean, reason: string | undefined) {
    if (userId === adminId) throw new BadRequestException('Vous ne pouvez pas suspendre votre propre compte');
    const user = await this.prisma.user.findUnique({ where: { id: userId }, select: { id: true, status: true, adminRole: { select: { role: true } } } });
    if (!user) throw new NotFoundException();
    if (user.status === 'DELETED') throw new ConflictException('Ce compte a été supprimé');
    if (suspended && !reason?.trim()) throw new BadRequestException('Un motif est obligatoire');

    const actor = await this.prisma.adminRole.findUnique({ where: { userId: adminId } });
    if (user.adminRole?.role === 'SUPER_ADMIN' && actor?.role !== 'SUPER_ADMIN') throw new ForbiddenException();

    let cancelledTrips = 0;
    let cancelledBookings = 0;
    if (suspended) {
      await this.prisma.$transaction([
        this.prisma.user.update({ where: { id: userId }, data: { status: 'SUSPENDED' } }),
        this.prisma.authSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date() } }),
      ]);
      const trips = await this.prisma.trip.findMany({ where: { driverId: userId, status: 'SCHEDULED' }, select: { id: true } });
      for (const t of trips) {
        await this.trips.cancel(userId, t.id);
        cancelledTrips++;
      }
      const bookings = await this.prisma.booking.findMany({ where: { passengerId: userId, status: { in: ['PENDING', 'ACCEPTED'] }, trip: { status: 'SCHEDULED' } }, select: { id: true } });
      for (const b of bookings) {
        await this.bookings.cancel(userId, b.id).catch(() => undefined);
        cancelledBookings++;
      }
    } else {
      await this.prisma.user.update({ where: { id: userId }, data: { status: 'ACTIVE' } });
    }
    await this.audit.record(adminId, suspended ? 'USER_SUSPENDED' : 'USER_REACTIVATED', { type: 'User', id: userId }, { reason: reason ?? null, cancelledTrips, cancelledBookings });
    return { userId, status: suspended ? 'SUSPENDED' : 'ACTIVE', cancelledTrips, cancelledBookings };
  }
}
