import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { isOwnedStorageKey } from '../storage/storage-keys';
import { StorageService } from '../storage/storage.service';

/** Une suppression de compte exige une connexion par code datant de moins de 10 minutes. */
const DELETE_MAX_AUTH_AGE_MS = 10 * 60_000;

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
  private readonly logger = new Logger(UsersService.name);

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
    if (!isOwnedStorageKey(storageKey, 'users', id)) throw new ForbiddenException();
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
   * Tout se fait dans une seule transaction (y compris le contrôle des trajets à venir) ; les fichiers du stockage
   * ne sont supprimés qu'ensuite : un échec de stockage ne peut pas laisser une base à moitié effacée.
   * Les messages échangés sont conservés 365 jours puis purgés (docs/SECURITE.md).
   */
  async deleteAccount(id: string, sessionId: string): Promise<void> {
    const session = await this.prisma.authSession.findUnique({ where: { id: sessionId }, select: { authenticatedAt: true } });
    if (!session) throw new ForbiddenException();
    if (Date.now() - session.authenticatedAt.getTime() > DELETE_MAX_AUTH_AGE_MS) {
      throw new ForbiddenException({ message: 'Reconnexion requise', code: 'REAUTH_REQUIRED' });
    }

    const keys = await this.prisma.$transaction(async (tx) => {
      const [trips, bookings] = await Promise.all([
        tx.trip.count({ where: { driverId: id, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } } }),
        tx.booking.count({
          where: { passengerId: id, status: { in: ['PENDING', 'ACCEPTED'] }, trip: { status: { in: ['SCHEDULED', 'IN_PROGRESS'] } } },
        }),
      ]);
      if (trips + bookings > 0) throw new ConflictException('Annulez vos trajets et réservations à venir avant de supprimer le compte');

      const [docs, user, identity, vehiclePhotos, vehicles] = await Promise.all([
        tx.driverDocument.findMany({ where: { driverId: id }, select: { storageKey: true } }),
        tx.user.findUnique({ where: { id }, select: { photoKey: true } }),
        tx.identityVerification.findMany({ where: { userId: id }, select: { storageKey: true } }),
        tx.vehiclePhoto.findMany({ where: { vehicle: { driverId: id } }, select: { storageKey: true } }),
        tx.vehicle.findMany({ where: { driverId: id }, select: { id: true } }),
      ]);

      await tx.authSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await tx.deviceToken.deleteMany({ where: { userId: id } });
      await tx.notification.deleteMany({ where: { userId: id } });
      await tx.savedSearch.deleteMany({ where: { userId: id } });
      await tx.payoutAccount.deleteMany({ where: { userId: id } });
      await tx.driverDocument.deleteMany({ where: { driverId: id } });
      await tx.identityVerification.deleteMany({ where: { userId: id } });
      await tx.vehiclePhoto.deleteMany({ where: { vehicle: { driverId: id } } });
      // La plaque est unique et personnelle : jeton aléatoire ; l'historique des trajets garde un véhicule anonyme.
      for (const v of vehicles) {
        await tx.vehicle.update({
          where: { id: v.id },
          data: { plate: `deleted-${randomUUID()}`, brand: '', model: '', color: '', active: false, rejectionReason: null },
        });
      }
      await tx.review.updateMany({ where: { authorId: id }, data: { comment: null } });
      await tx.review.updateMany({ where: { targetId: id }, data: { disputeReason: null } });
      await tx.driver.updateMany({ where: { userId: id }, data: { rejectionReason: null } });
      await tx.user.update({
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
      });
      await tx.auditLog.create({ data: { actorId: id, action: 'ACCOUNT_DELETED', targetType: 'User', targetId: id } });

      return [
        ...docs.map((d) => d.storageKey),
        ...identity.map((d) => d.storageKey),
        ...vehiclePhotos.map((p) => p.storageKey),
        ...(user?.photoKey ? [user.photoKey] : []),
      ];
    });

    // Fichiers après la base : un objet orphelin éventuel est expiré par la règle de cycle de vie du bucket.
    await Promise.all(keys.map((k) => this.storage.delete(k).catch((e: Error) => this.logger.warn(`Fichier non supprimé : ${e.message}`))));
  }
}
