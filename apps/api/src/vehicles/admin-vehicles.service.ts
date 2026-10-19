import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { VehicleVerification } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { maskPhoneForStaff } from '../admin/phone-mask';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { VerifyVehicleDto } from './vehicles.dto';
import { VEHICLE_LINK_TTL_SECONDS } from './vehicles.rules';

const MAX_PAGE = 100;

@Injectable()
export class AdminVehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
  ) {}

  private sign(key: string) {
    return this.storage.downloadUrl(key, VEHICLE_LINK_TTL_SECONDS);
  }

  /** File d'attente : véhicules à vérifier, du plus ancien au plus récent, photos en liens signés courts. */
  async pending(take = 50, skip = 0) {
    const vehicles = await this.prisma.vehicle.findMany({
      where: { verification: VehicleVerification.PENDING },
      orderBy: { createdAt: 'asc' },
      take: Math.min(Math.max(take, 1), MAX_PAGE),
      skip: Math.max(skip, 0),
      include: {
        photos: { orderBy: { position: 'asc' } },
        driver: { select: { user: { select: { firstName: true, lastName: true, phone: true } } } },
      },
    });
    return Promise.all(
      vehicles.map(async ({ photos, driver, ...v }) => ({
        ...v,
        owner: { ...driver.user, phone: maskPhoneForStaff(driver.user.phone) },
        photos: await Promise.all(photos.map(async (p) => ({ id: p.id, position: p.position, url: await this.sign(p.storageKey) }))),
      })),
    );
  }

  /** Détail avec justificatifs (carte grise, assurance, contrôle technique) : la consultation est journalisée. */
  async detail(adminId: string, id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id }, include: { photos: { orderBy: { position: 'asc' } } } });
    if (!vehicle) throw new NotFoundException();
    const docs = await this.prisma.driverDocument.findMany({ where: { vehicleId: id } });
    await this.audit.record(adminId, 'VEHICLE_DOCUMENTS_VIEWED', { type: 'Vehicle', id });
    const { photos, ...rest } = vehicle;
    return {
      ...rest,
      photos: await Promise.all(photos.map(async (p) => ({ id: p.id, position: p.position, url: await this.sign(p.storageKey) }))),
      documents: await Promise.all(
        docs.map(async ({ storageKey, ...d }) => ({ id: d.id, type: d.type, status: d.status, expiresAt: d.expiresAt, url: await this.sign(storageKey) })),
      ),
    };
  }

  /** Approuve ou refuse. Garde atomique sur l'état lu : de deux décisions simultanées, une seule est appliquée. */
  async verify(adminId: string, id: string, dto: VerifyVehicleDto) {
    const approve = dto.decision === 'approve';
    const reason = dto.reason?.trim();
    if (!approve && !reason) throw new BadRequestException('Un motif est obligatoire pour un refus');

    const vehicle = await this.prisma.vehicle.findUnique({
      where: { id },
      select: { driverId: true, verification: true, _count: { select: { photos: true } } },
    });
    if (!vehicle) throw new NotFoundException();
    if (vehicle.driverId === adminId) throw new ForbiddenException('Vous ne pouvez pas décider de votre propre dossier');
    // L'approbation ne vaut que pour un véhicule en attente ; un refus peut aussi révoquer une vérification accordée.
    const decidable: VehicleVerification[] = approve ? [VehicleVerification.PENDING] : [VehicleVerification.PENDING, VehicleVerification.VERIFIED];
    if (!decidable.includes(vehicle.verification)) throw new ConflictException('Ce véhicule a déjà été traité');
    if (approve && vehicle._count.photos < 1) throw new BadRequestException('Au moins une photo est nécessaire pour valider un véhicule');

    const status = approve ? VehicleVerification.VERIFIED : VehicleVerification.REJECTED;
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const guard = await tx.vehicle.updateMany({
        where: { id, verification: vehicle.verification },
        data: approve
          ? { verification: status, verifiedAt: now, verifiedBy: adminId, rejectionReason: null }
          : { verification: status, verifiedAt: null, verifiedBy: adminId, rejectionReason: reason },
      });
      if (guard.count !== 1) throw new ConflictException('Ce véhicule a déjà été traité');
      await tx.notification.create({
        data: {
          userId: vehicle.driverId,
          channel: 'PUSH',
          type: approve ? 'VEHICLE_VERIFIED' : 'VEHICLE_REJECTED',
          payload: approve ? {} : { note: reason ?? null },
          dedupeKey: `vehicle:${id}:${status}:${now.getTime()}`,
        },
      });
    });
    await this.audit.record(adminId, approve ? 'VEHICLE_VERIFIED' : 'VEHICLE_REJECTED', { type: 'Vehicle', id }, { reason: reason ?? null });
    return { id, verification: status };
  }
}
