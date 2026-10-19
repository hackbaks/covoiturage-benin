import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, VehicleVerification } from '@prisma/client';
import { randomUUID } from 'crypto';
import { AuditService } from '../admin/audit.service';
import { VehicleDto } from '../drivers/drivers.dto';
import { PrismaService } from '../prisma/prisma.service';
import { isOwnedStorageKey } from '../storage/storage-keys';
import { StorageService } from '../storage/storage.service';
import { UpdateVehicleDto } from './vehicles.dto';
import {
  VEHICLE_LINK_TTL_SECONDS,
  VEHICLE_PHOTO_EXTENSIONS,
  VEHICLE_PHOTO_MAX,
  VEHICLE_PHOTO_TYPES,
  normalizePlate,
  planVehicleUpdate,
  vehiclePhotoPrefix,
} from './vehicles.rules';

const PLATE_TAKEN = 'Cette plaque est déjà enregistrée';

const isUniqueViolation = (e: unknown): boolean => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

@Injectable()
export class VehiclesService {
  private readonly logger = new Logger(VehiclesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  private async requireDriver(userId: string) {
    const driver = await this.prisma.driver.findUnique({ where: { userId }, select: { userId: true } });
    if (!driver) throw new ForbiddenException("Activez d'abord le mode conducteur");
  }

  private async owned(userId: string, id: string) {
    const vehicle = await this.prisma.vehicle.findFirst({ where: { id, driverId: userId } });
    if (!vehicle) throw new NotFoundException();
    return vehicle;
  }

  private async isAdmin(userId: string): Promise<boolean> {
    return (await this.prisma.adminRole.count({ where: { userId, role: { in: ['VERIFICATION', 'SUPER_ADMIN'] } } })) > 0;
  }

  private async signedPhotos(photos: { id: string; storageKey: string; position: number }[]) {
    return Promise.all(
      [...photos]
        .sort((a, b) => a.position - b.position)
        .map(async (p) => ({ id: p.id, position: p.position, url: await this.storage.downloadUrl(p.storageKey, VEHICLE_LINK_TTL_SECONDS) })),
    );
  }

  // ---- Véhicules du conducteur ----

  list(userId: string) {
    return this.prisma.vehicle.findMany({ where: { driverId: userId }, orderBy: { createdAt: 'asc' } });
  }

  async create(userId: string, dto: VehicleDto) {
    await this.requireDriver(userId);
    try {
      const vehicle = await this.prisma.vehicle.create({ data: { ...dto, plate: normalizePlate(dto.plate), driverId: userId } });
      await this.audit.record(userId, 'VEHICLE_CREATED', { type: 'Vehicle', id: vehicle.id }, { plate: vehicle.plate, brand: vehicle.brand, model: vehicle.model, color: vehicle.color });
      return vehicle;
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException(PLATE_TAKEN);
      throw e;
    }
  }

  /** Propriétaire et administrateurs : tout. Autres : infos publiques ; la plaque seulement pour un passager accepté. */
  async get(viewerId: string, id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id }, include: { photos: true } });
    if (!vehicle) throw new NotFoundException();
    const photos = await this.signedPhotos(vehicle.photos);
    const verified = vehicle.verification === VehicleVerification.VERIFIED;

    if (vehicle.driverId === viewerId || (await this.isAdmin(viewerId))) {
      const full: Partial<typeof vehicle> = { ...vehicle };
      delete full.photos;
      return { ...full, verified, photos };
    }
    const accepted =
      (await this.prisma.booking.count({ where: { passengerId: viewerId, status: 'ACCEPTED', trip: { vehicleId: id } } })) > 0;
    return {
      id: vehicle.id,
      brand: vehicle.brand,
      model: vehicle.model,
      color: vehicle.color,
      seats: vehicle.seats,
      verified,
      photos,
      ...(accepted ? { plate: vehicle.plate } : {}),
    };
  }

  async verification(viewerId: string, id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
      select: {
        driverId: true,
        verification: true,
        rejectionReason: true,
        verifiedAt: true,
        _count: { select: { photos: true } },
      },
    });
    if (!vehicle) throw new NotFoundException();
    if (vehicle.driverId !== viewerId && !(await this.isAdmin(viewerId))) throw new NotFoundException();
    const documents = await this.prisma.driverDocument.findMany({
      where: { vehicleId: id },
      select: { id: true, type: true, status: true, expiresAt: true, reviewNote: true },
    });
    return {
      verification: vehicle.verification,
      verified: vehicle.verification === VehicleVerification.VERIFIED,
      rejectionReason: vehicle.rejectionReason,
      verifiedAt: vehicle.verifiedAt,
      photoCount: vehicle._count.photos,
      documents,
    };
  }

  async update(userId: string, id: string, dto: UpdateVehicleDto) {
    const current = await this.owned(userId, id);
    const plan = planVehicleUpdate(current, dto);
    if (plan.error) throw new ConflictException(plan.error);
    if (!Object.keys(plan.data).length) return current;

    const identityTouched = plan.resetsVerification || plan.plateChanged;
    const data: Prisma.VehicleUncheckedUpdateManyInput = {
      ...plan.data,
      ...(plan.resetsVerification
        ? { verification: VehicleVerification.PENDING, verifiedAt: null, verifiedBy: null, rejectionReason: null }
        : {}),
    };
    try {
      // Garde sur l'état lu : une vérification survenue entre-temps (plaque désormais figée) fait échouer l'écriture.
      const done = await this.prisma.vehicle.updateMany({
        where: { id, driverId: userId, ...(identityTouched ? { verification: current.verification } : {}) },
        data,
      });
      if (done.count !== 1) throw new ConflictException('Le véhicule vient d’être modifié ou vérifié : rechargez puis réessayez');
    } catch (e) {
      if (isUniqueViolation(e)) throw new ConflictException(PLATE_TAKEN);
      throw e;
    }
    const action = 'active' in plan.changes && Object.keys(plan.changes).length === 1
      ? (plan.changes.active.to ? 'VEHICLE_REACTIVATED' : 'VEHICLE_DEACTIVATED')
      : 'VEHICLE_UPDATED';
    await this.audit.record(userId, action, { type: 'Vehicle', id }, { changes: plan.changes as unknown as Prisma.InputJsonValue, backToPending: plan.resetsVerification });
    return this.prisma.vehicle.findUniqueOrThrow({ where: { id } });
  }

  async remove(userId: string, id: string) {
    const vehicle = await this.owned(userId, id);
    const upcoming = await this.prisma.trip.count({ where: { vehicleId: id, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } } });
    if (upcoming > 0) throw new ConflictException('Ce véhicule est utilisé par des trajets à venir');
    const photos = await this.prisma.vehiclePhoto.findMany({ where: { vehicleId: id }, select: { storageKey: true } });
    await this.prisma.vehicle.delete({ where: { id } });
    await this.audit.record(userId, 'VEHICLE_DELETED', { type: 'Vehicle', id }, { plate: vehicle.plate });
    // Les fichiers sont retirés après la ligne : un échec de stockage ne doit pas ressusciter le véhicule.
    for (const p of photos) await this.storage.delete(p.storageKey).catch((e: Error) => this.logger.warn(`Photo non supprimée : ${e.message}`));
  }

  // ---- Photos ----

  async createPhotoUpload(userId: string, id: string, contentType: string) {
    await this.owned(userId, id);
    const ext = VEHICLE_PHOTO_EXTENSIONS[contentType];
    if (!ext) throw new BadRequestException('Format accepté : JPEG ou PNG');
    const key = `${vehiclePhotoPrefix(userId, id)}${randomUUID()}.${ext}`;
    return { key, ...(await this.storage.createUpload(key, contentType)) };
  }

  async addPhotos(userId: string, id: string, storageKeys: string[]) {
    await this.owned(userId, id);
    const keys = [...new Set(storageKeys)];
    if (keys.some((k) => !isOwnedStorageKey(k, 'vehicles', userId, id))) throw new ForbiddenException();
    for (const key of keys) {
      if (!(await this.storage.headValidated(key, VEHICLE_PHOTO_TYPES))) {
        throw new BadRequestException('Photo introuvable ou invalide (JPEG ou PNG, 5 Mo max)');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      // Verrou sur la ligne du véhicule : deux ajouts simultanés ne peuvent pas dépasser le maximum.
      await tx.$queryRaw`SELECT id FROM "Vehicle" WHERE id = ${id} FOR UPDATE`;
      const existing = await tx.vehiclePhoto.findMany({ where: { vehicleId: id }, select: { storageKey: true, position: true } });
      if (keys.some((k) => existing.some((p) => p.storageKey === k))) throw new ConflictException('Cette photo est déjà enregistrée');
      if (existing.length + keys.length > VEHICLE_PHOTO_MAX) {
        throw new BadRequestException(`Un véhicule peut avoir ${VEHICLE_PHOTO_MAX} photos au maximum`);
      }
      const start = existing.reduce((max, p) => Math.max(max, p.position + 1), 0);
      await tx.vehiclePhoto.createMany({ data: keys.map((storageKey, i) => ({ vehicleId: id, storageKey, position: start + i })) });
      // Un véhicule refusé ou déjà vérifié dont les photos changent revient en file de vérification.
      await tx.vehicle.updateMany({
        where: { id, verification: { in: [VehicleVerification.REJECTED, VehicleVerification.VERIFIED] } },
        data: { verification: VehicleVerification.PENDING, rejectionReason: null, verifiedAt: null, verifiedBy: null },
      });
    });
    await this.audit.record(userId, 'VEHICLE_PHOTOS_ADDED', { type: 'Vehicle', id }, { count: keys.length });
    return this.signedPhotos(await this.prisma.vehiclePhoto.findMany({ where: { vehicleId: id } }));
  }

  async removePhoto(userId: string, id: string, photoId: string) {
    await this.owned(userId, id);
    const photo = await this.prisma.vehiclePhoto.findFirst({ where: { id: photoId, vehicleId: id } });
    if (!photo) throw new NotFoundException();
    // Base d'abord : la dernière photo retirée d'un véhicule vérifié le remet en file de vérification.
    await this.prisma.$transaction(async (tx) => {
      await tx.vehiclePhoto.delete({ where: { id: photoId } });
      if ((await tx.vehiclePhoto.count({ where: { vehicleId: id } })) === 0) {
        await tx.vehicle.updateMany({
          where: { id, verification: VehicleVerification.VERIFIED },
          data: { verification: VehicleVerification.PENDING, verifiedAt: null, verifiedBy: null },
        });
      }
    });
    await this.audit.record(userId, 'VEHICLE_PHOTO_REMOVED', { type: 'Vehicle', id }, { photoId });
    await this.storage.delete(photo.storageKey).catch((e: Error) => this.logger.warn(`Photo non supprimée : ${e.message}`));
  }
}
