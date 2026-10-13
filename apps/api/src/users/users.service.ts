import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

const PROFILE_SELECT = {
  id: true,
  phone: true,
  firstName: true,
  lastName: true,
  district: true,
  photoKey: true,
  consentAt: true,
  createdAt: true,
  identityStatus: true,
  identityVerifiedAt: true,
} as const;

const IMAGE_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };

/** Ajoute le badge `identityVerified` (dérivé du statut) au profil renvoyé à l'application. */
function withIdentityBadge<T extends { identityStatus: string }>(profile: T): T & { identityVerified: boolean } {
  return { ...profile, identityVerified: profile.identityStatus === 'VERIFIED' };
}

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  /** Profil avec le badge d'identité, la note moyenne et le nombre d'évaluations reçues. */
  async me(id: string) {
    const [profile, reviews] = await Promise.all([
      this.prisma.user.findUniqueOrThrow({ where: { id }, select: PROFILE_SELECT }),
      this.prisma.review.aggregate({ where: { targetId: id }, _avg: { rating: true }, _count: true }),
    ]);
    return { ...withIdentityBadge(profile), rating: reviews._avg.rating, ratingCount: reviews._count };
  }

  async update(id: string, data: { firstName?: string; lastName?: string; district?: string }) {
    return withIdentityBadge(await this.prisma.user.update({ where: { id }, data, select: PROFILE_SELECT }));
  }

  recordConsent(id: string) {
    return this.prisma.user.update({ where: { id }, data: { consentAt: new Date() }, select: { consentAt: true } });
  }

  async createPhotoUpload(id: string, contentType: string) {
    const ext = IMAGE_EXT[contentType];
    if (!ext) throw new BadRequestException('Format accepté : JPEG ou PNG');
    const key = `users/${id}/${randomUUID()}.${ext}`;
    return { key, ...(await this.storage.createUpload(key, contentType)) };
  }

  async setPhoto(id: string, storageKey: string) {
    if (!storageKey.startsWith(`users/${id}/`)) throw new ForbiddenException();
    if (!(await this.storage.headValidated(storageKey, ['image/jpeg', 'image/png']))) {
      throw new BadRequestException('Photo introuvable ou invalide (JPEG ou PNG, 5 Mo max)');
    }
    return withIdentityBadge(await this.prisma.user.update({ where: { id }, data: { photoKey: storageKey }, select: PROFILE_SELECT }));
  }

  /** Un jeton appartient à un seul utilisateur : s'il change de compte sur l'appareil, il est réaffecté. */
  async registerDeviceToken(userId: string, token: string, platform: string) {
    await this.prisma.deviceToken.upsert({
      where: { token },
      update: { userId, platform },
      create: { userId, token, platform },
    });
  }

  /**
   * Suppression du compte : les données personnelles sont effacées, l'historique des trajets
   * est conservé sous une identité anonyme (les autres participants gardent leurs réservations).
   */
  async deleteAccount(id: string) {
    const [trips, bookings] = await Promise.all([
      this.prisma.trip.count({ where: { driverId: id, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } } }),
      this.prisma.booking.count({
        where: { passengerId: id, status: { in: ['PENDING', 'ACCEPTED'] }, trip: { status: { in: ['SCHEDULED', 'IN_PROGRESS'] } } },
      }),
    ]);
    if (trips + bookings > 0) {
      throw new ConflictException('Annulez vos trajets et réservations à venir avant de supprimer le compte');
    }

    // Pièces d'identité et documents : supprimés du stockage puis de la base.
    const [docs, user, identity, vehiclePhotos] = await Promise.all([
      this.prisma.driverDocument.findMany({ where: { driverId: id }, select: { storageKey: true } }),
      this.prisma.user.findUnique({ where: { id }, select: { photoKey: true } }),
      this.prisma.identityVerification.findMany({ where: { userId: id }, select: { storageKey: true } }),
      this.prisma.vehiclePhoto.findMany({ where: { vehicle: { driverId: id } }, select: { storageKey: true } }),
    ]);
    const keys = [
      ...docs.map((d) => d.storageKey),
      ...identity.map((d) => d.storageKey),
      ...vehiclePhotos.map((p) => p.storageKey),
      ...(user?.photoKey ? [user.photoKey] : []),
    ];
    await Promise.all(keys.map((k) => this.storage.delete(k)));

    await this.prisma.$transaction([
      this.prisma.authSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
      this.prisma.deviceToken.deleteMany({ where: { userId: id } }),
      this.prisma.driverDocument.deleteMany({ where: { driverId: id } }),
      this.prisma.identityVerification.deleteMany({ where: { userId: id } }),
      this.prisma.vehiclePhoto.deleteMany({ where: { vehicle: { driverId: id } } }),
      this.prisma.user.update({
        where: { id },
        data: {
          status: 'DELETED',
          phone: `deleted-${randomUUID()}`,
          firstName: null,
          lastName: null,
          district: null,
          photoKey: null,
          identityStatus: 'NONE',
          identityVerifiedAt: null,
        },
      }),
      this.prisma.auditLog.create({ data: { actorId: id, action: 'ACCOUNT_DELETED', targetType: 'User', targetId: id } }),
    ]);
  }
}
