import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { VerificationStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { SettingsService } from '../settings/settings.service';
import { StorageService } from '../storage/storage.service';
import { VEHICLE_DOCUMENT_TYPES, normalizePlate } from '../vehicles/vehicles.rules';
import { SUSPENSION_CAUSES, refundsByTrip, sumRefunds } from '../trips/trip-cancellation';
import { RegisterDocumentDto } from './drivers.dto';
import { driverStatusOf } from './driver-status';
import { DEFAULT_DOCUMENT_REQUIREMENTS, DocumentRequirements, pickDocumentRequirements } from './document-requirements';
import { evaluateEligibility, evaluateVehicles, withVehicles } from './eligibility';

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };

@Injectable()
export class DriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    @Optional() private readonly settings?: SettingsService,
  ) {}

  /** Passage en mode conducteur. Idempotent. */
  apply(userId: string) {
    return this.prisma.driver.upsert({ where: { userId }, update: {}, create: { userId } });
  }

  private async requireDriver(userId: string) {
    const driver = await this.prisma.driver.findUnique({ where: { userId } });
    if (!driver) throw new ForbiddenException("Activez d'abord le mode conducteur");
    return driver;
  }

  async me(userId: string) {
    const driver = await this.prisma.driver.findUnique({
      where: { userId },
      include: {
        // La clé de stockage n'est jamais renvoyée au mobile.
        documents: { select: { id: true, type: true, status: true, expiresAt: true, reviewNote: true, createdAt: true, vehicleId: true } },
        vehicles: true,
        user: { select: { countryId: true } },
      },
    });
    if (!driver) throw new NotFoundException();
    const { user, suspendedAt, suspensionReason, ...rest } = driver;
    // Pièces exigées dans le pays : celles du conducteur et celles de chaque véhicule (au moins un véhicule en règle).
    const requirements = this.settings ? await this.settings.documentRequirements(user.countryId) : DEFAULT_DOCUMENT_REQUIREMENTS;
    const eligibility = withVehicles(
      evaluateEligibility(
        { verificationStatus: driver.verificationStatus, suspended: driver.suspended, vehicleCount: driver.vehicles.length, documents: driver.documents },
        new Date(),
        requirements.driver,
      ),
      evaluateVehicles(driver.vehicles, driver.documents, requirements),
    );
    const personalDocumentCount = driver.documents.filter((d) => !d.vehicleId).length;
    // Suspension en cours : depuis quand, pourquoi, et ce qu'elle a coûté aux trajets (annulés, passagers remboursés).
    const suspension = driver.suspended ? { suspendedAt, suspensionReason, cancelledTrips: await this.suspensionCancellations(userId, suspendedAt) } : {};
    return { ...rest, ...suspension, ...driverStatusOf({ ...driver, personalDocumentCount }), requiredDocuments: requirements, eligibility };
  }

  /** Trajets annulés par la suspension en cours (depuis son début ; tous ceux dus à une suspension si la date est inconnue). */
  private async suspensionCancellations(userId: string, since: Date | null) {
    const trips = await this.prisma.trip.findMany({
      where: { driverId: userId, cancelReason: { in: [...SUSPENSION_CAUSES] }, ...(since ? { cancelledAt: { gte: since } } : {}) },
      select: { id: true },
    });
    const refunds = sumRefunds((await refundsByTrip(this.prisma, trips.map((t) => t.id))).values());
    return { count: trips.length, ...refunds };
  }

  /** Pièces exigées dans le pays de l'utilisateur (mêmes règles que `requiredDocuments` de `GET /drivers/me`, avant toute candidature). */
  async requirements(userId: string): Promise<DocumentRequirements> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { countryId: true } });
    return pickDocumentRequirements(this.settings ? await this.settings.documentRequirements(user.countryId) : DEFAULT_DOCUMENT_REQUIREMENTS);
  }

  async createUploadUrl(userId: string, contentType: string) {
    await this.requireDriver(userId);
    const key = `drivers/${userId}/${randomUUID()}.${EXTENSIONS[contentType]}`;
    return { key, ...(await this.storage.createUpload(key, contentType)) };
  }

  async registerDocument(userId: string, dto: RegisterDocumentDto) {
    await this.requireDriver(userId);
    // La clé doit appartenir au conducteur : empêche de rattacher le fichier d'un autre utilisateur.
    if (!dto.storageKey.startsWith(`drivers/${userId}/`)) throw new ForbiddenException();
    if (!(await this.storage.headValidated(dto.storageKey))) {
      throw new BadRequestException('Fichier introuvable ou invalide (JPEG, PNG ou PDF, 5 Mo max)');
    }
    const already = await this.prisma.driverDocument.findFirst({ where: { storageKey: dto.storageKey }, select: { id: true } });
    if (already) throw new ConflictException('Ce fichier est déjà enregistré');
    if (dto.vehicleId) {
      if (!VEHICLE_DOCUMENT_TYPES.includes(dto.type)) {
        throw new BadRequestException('Seuls la carte grise, l’assurance et le contrôle technique se rattachent à un véhicule');
      }
      await this.ownedVehicle(userId, dto.vehicleId);
    }

    const doc = await this.prisma.$transaction(async (tx) => {
      const created = await tx.driverDocument.create({
        data: {
          driverId: userId,
          type: dto.type,
          storageKey: dto.storageKey,
          expiresAt: dto.expiresAt,
          vehicleId: dto.vehicleId,
        },
        select: { id: true, type: true, status: true, expiresAt: true },
      });
      // Tout nouveau document personnel remet le dossier en file de vérification ; un justificatif de véhicule,
      // examiné avec le véhicule, ne retire pas au conducteur son statut vérifié.
      if (!dto.vehicleId) {
        await tx.driver.update({ where: { userId }, data: { verificationStatus: VerificationStatus.UNDER_REVIEW } });
      }
      return created;
    });
    return doc;
  }

  // Les véhicules sont gérés par le module `vehicles` ; ce contrôle ne sert qu'au rattachement d'un justificatif.
  private async ownedVehicle(userId: string, id: string) {
    const vehicle = await this.prisma.vehicle.findFirst({ where: { id, driverId: userId }, select: { id: true } });
    if (!vehicle) throw new NotFoundException();
    return vehicle;
  }
}

export { normalizePlate };
