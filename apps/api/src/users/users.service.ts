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
} as const;

const IMAGE_EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  me(id: string) {
    return this.prisma.user.findUniqueOrThrow({ where: { id }, select: PROFILE_SELECT });
  }

  update(id: string, data: { firstName?: string; lastName?: string; district?: string }) {
    return this.prisma.user.update({ where: { id }, data, select: PROFILE_SELECT });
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
    return this.prisma.user.update({ where: { id }, data: { photoKey: storageKey }, select: PROFILE_SELECT });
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
    const [docs, user] = await Promise.all([
      this.prisma.driverDocument.findMany({ where: { driverId: id }, select: { storageKey: true } }),
      this.prisma.user.findUnique({ where: { id }, select: { photoKey: true } }),
    ]);
    const keys = [...docs.map((d) => d.storageKey), ...(user?.photoKey ? [user.photoKey] : [])];
    await Promise.all(keys.map((k) => this.storage.delete(k)));

    await this.prisma.$transaction([
      this.prisma.authSession.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: new Date() } }),
      this.prisma.deviceToken.deleteMany({ where: { userId: id } }),
      this.prisma.driverDocument.deleteMany({ where: { driverId: id } }),
      this.prisma.user.update({
        where: { id },
        data: {
          status: 'DELETED',
          phone: `deleted-${randomUUID()}`,
          firstName: null,
          lastName: null,
          district: null,
          photoKey: null,
        },
      }),
      this.prisma.auditLog.create({ data: { actorId: id, action: 'ACCOUNT_DELETED', targetType: 'User', targetId: id } }),
    ]);
  }
}
