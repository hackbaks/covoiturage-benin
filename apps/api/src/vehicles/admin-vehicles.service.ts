import { BadRequestException, ConflictException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { VehicleVerification, VerificationStatus } from '@prisma/client';
import { AuditService } from '../admin/audit.service';
import { DEFAULT_DOCUMENT_REQUIREMENTS, documentLabel, vehicleDocumentIssues } from '../drivers/document-requirements';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { ReviewVehicleDocumentDto, VerifyVehicleDto } from './vehicles.dto';
import { VEHICLE_LINK_TTL_SECONDS } from './vehicles.rules';

const MAX_PAGE = 100;

@Injectable()
export class AdminVehiclesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    @Optional() private readonly settings?: SettingsService,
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
        owner: driver.user,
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
      select: { id: true, plate: true, driverId: true, verification: true, driver: { select: { user: { select: { countryId: true } } } }, _count: { select: { photos: true } } },
    });
    if (!vehicle) throw new NotFoundException();
    // L'approbation ne vaut que pour un véhicule en attente ; un refus peut aussi révoquer une vérification accordée.
    const decidable: VehicleVerification[] = approve ? [VehicleVerification.PENDING] : [VehicleVerification.PENDING, VehicleVerification.VERIFIED];
    if (!decidable.includes(vehicle.verification)) throw new ConflictException('Ce véhicule a déjà été traité');
    if (approve && vehicle._count.photos < 1) throw new BadRequestException('Au moins une photo est nécessaire pour valider un véhicule');
    if (approve) {
      // On n'approuve pas un véhicule dont une pièce exigée manque, est refusée, a expiré ou n'a pas de date quand elle est requise.
      // Les pièces encore « en attente » ne bloquent pas : c'est justement cette approbation qui les vérifie.
      const docs = await this.prisma.driverDocument.findMany({ where: { vehicleId: id }, select: { type: true, expiresAt: true, status: true, vehicleId: true } });
      const requirements = this.settings ? await this.settings.documentRequirements(vehicle.driver.user.countryId) : DEFAULT_DOCUMENT_REQUIREMENTS;
      const reviewed = docs.map((d) => (d.status === VerificationStatus.SUBMITTED || d.status === VerificationStatus.UNDER_REVIEW ? { ...d, status: VerificationStatus.VERIFIED } : d));
      const reasons = vehicleDocumentIssues(vehicle, reviewed, requirements);
      if (reasons.length) throw new BadRequestException({ message: 'Pièces du véhicule incomplètes', reasons });
    }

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
      // Les justificatifs examinés avec le véhicule sont vérifiés par la même décision.
      if (approve) {
        await tx.driverDocument.updateMany({
          where: { vehicleId: id, status: { in: [VerificationStatus.SUBMITTED, VerificationStatus.UNDER_REVIEW] } },
          data: { status: VerificationStatus.VERIFIED, reviewedBy: adminId },
        });
      }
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

  /**
   * Décision sur UNE pièce du véhicule : utile pour une pièce déposée après l'approbation du véhicule (assurance renouvelée,
   * carte grise remplacée), ou pour refuser une pièce sans refuser tout le véhicule. Garde atomique sur l'état lu.
   */
  async reviewDocument(adminId: string, vehicleId: string, documentId: string, dto: ReviewVehicleDocumentDto) {
    const note = dto.note?.trim();
    if (dto.decision !== 'VERIFIED' && !note) throw new BadRequestException('Un motif est obligatoire pour un refus ou une demande de complément');
    const doc = await this.prisma.driverDocument.findFirst({ where: { id: documentId, vehicleId }, select: { id: true, type: true, driverId: true, status: true } });
    if (!doc) throw new NotFoundException();

    const now = new Date();
    const status = dto.decision as VerificationStatus;
    const done = await this.prisma.$transaction(async (tx) => {
      const guard = await tx.driverDocument.updateMany({
        where: { id: doc.id, status: doc.status },
        data: { status, reviewedBy: adminId, reviewNote: note ?? null, ...(dto.expiresAt ? { expiresAt: dto.expiresAt } : {}) },
      });
      if (guard.count !== 1) throw new ConflictException('Cette pièce vient d’être traitée : rechargez le dossier');
      await tx.notification.create({
        data: {
          userId: doc.driverId,
          channel: 'PUSH',
          type: dto.decision === 'VERIFIED' ? 'DOCUMENT_VERIFIED' : 'DOCUMENT_REJECTED',
          payload: { documentLabel: documentLabel(doc.type), note: note ?? null, vehicleId },
          dedupeKey: `vehicle-document:${doc.id}:${status}:${now.getTime()}`,
        },
      });
      return true;
    });
    await this.audit.record(adminId, `VEHICLE_DOCUMENT_${dto.decision}`, { type: 'Vehicle', id: vehicleId }, {
      documentId: doc.id, documentType: doc.type, from: doc.status, note: note ?? null, expiresAt: dto.expiresAt?.toISOString() ?? null,
    });
    return { id: doc.id, type: doc.type, status, done };
  }
}
