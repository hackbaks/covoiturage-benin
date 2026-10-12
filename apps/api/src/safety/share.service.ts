import { ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import type { Env } from '../config/env';

const MAX_ACTIVE_SHARES = 5;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

@Injectable()
export class ShareService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private async assertInvolved(userId: string, tripId: string) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId } });
    if (!trip) throw new NotFoundException();
    if (trip.driverId !== userId) {
      const booking = await this.prisma.booking.count({ where: { tripId, passengerId: userId, status: 'ACCEPTED' } });
      if (!booking) throw new NotFoundException();
    }
    return trip;
  }

  /**
   * Crée un lien de suivi pour un proche. Le jeton (192 bits) n'est affiché qu'une fois : seule son
   * empreinte est conservée. Le lien expire 6 h après le départ et peut être révoqué à tout moment.
   */
  async create(userId: string, tripId: string, label?: string, now = new Date()) {
    const trip = await this.assertInvolved(userId, tripId);
    if (trip.status === 'CANCELLED' || trip.status === 'COMPLETED') throw new ConflictException('Ce trajet est terminé');

    const active = await this.prisma.tripShare.count({ where: { tripId, userId, revokedAt: null, expiresAt: { gt: now } } });
    if (active >= MAX_ACTIVE_SHARES) throw new UnprocessableEntityException(`${MAX_ACTIVE_SHARES} liens actifs maximum par trajet`);

    const token = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Math.max(trip.departureAt.getTime(), now.getTime()) + 6 * 3_600_000);
    const share = await this.prisma.tripShare.create({ data: { tripId, userId, tokenHash: hash(token), label, expiresAt }, select: { id: true } });
    return { id: share.id, url: `${this.config.get('PUBLIC_BASE_URL', { infer: true })}/api/v1/shared/${token}`, expiresAt };
  }

  list(userId: string, tripId: string) {
    return this.prisma.tripShare.findMany({
      where: { tripId, userId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true, label: true, expiresAt: true, createdAt: true },
    });
  }

  async revoke(userId: string, tripId: string, shareId: string) {
    await this.prisma.tripShare.updateMany({ where: { id: shareId, tripId, userId }, data: { revokedAt: new Date() } });
    return { revoked: true };
  }

  /**
   * Vue publique d'un lien (sans compte). Réponse identique pour un jeton inconnu, révoqué ou expiré.
   * La position n'est transmise que pendant le trajet, et jamais après son terme.
   */
  async view(token: string, now = new Date()) {
    const share = await this.prisma.tripShare.findUnique({
      where: { tokenHash: hash(token) },
      include: {
        trip: {
          select: {
            id: true, status: true, originLabel: true, destinationLabel: true, departureAt: true,
            vehicle: { select: { brand: true, model: true, color: true, plate: true } },
            driver: { select: { user: { select: { firstName: true } } } },
          },
        },
      },
    });
    if (!share || share.revokedAt || share.expiresAt <= now) throw new NotFoundException();

    let position: { lat: number; lng: number; updatedAt: Date } | null = null;
    if (share.trip.status === 'IN_PROGRESS') {
      const rows = await this.prisma.$queryRaw<{ lat: number; lng: number; updatedAt: Date }[]>(Prisma.sql`
        SELECT ST_Y(position::geometry) AS lat, ST_X(position::geometry) AS lng, "updatedAt"
        FROM "TripLocation" WHERE "tripId" = ${share.trip.id}`);
      position = rows[0] ?? null;
    }
    return {
      status: share.trip.status,
      originLabel: share.trip.originLabel,
      destinationLabel: share.trip.destinationLabel,
      departureAt: share.trip.departureAt,
      driverFirstName: share.trip.driver.user.firstName,
      vehicle: share.trip.vehicle,
      position,
    };
  }

  /** Position du conducteur pendant le trajet (une seule ligne par trajet, remplacée à chaque mise à jour). */
  async updatePosition(userId: string, tripId: string, lat: number, lng: number, now = new Date()) {
    const trip = await this.prisma.trip.findUnique({ where: { id: tripId }, select: { driverId: true, status: true } });
    if (!trip || trip.driverId !== userId) throw new NotFoundException();
    if (trip.status !== 'IN_PROGRESS') throw new ConflictException("Le trajet n'est pas en cours");
    await this.prisma.$executeRaw(Prisma.sql`
      INSERT INTO "TripLocation" ("tripId","position","updatedAt")
      VALUES (${tripId}, ST_SetSRID(ST_MakePoint(${lng}::float8, ${lat}::float8), 4326)::geography, (${now.toISOString()}::timestamptz AT TIME ZONE 'UTC'))
      ON CONFLICT ("tripId") DO UPDATE SET "position" = EXCLUDED."position", "updatedAt" = EXCLUDED."updatedAt"`);
    return { ok: true };
  }
}
