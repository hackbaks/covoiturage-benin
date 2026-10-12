import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, VerificationStatus } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';
import { RegisterDocumentDto, VehicleDto } from './drivers.dto';
import { evaluateEligibility } from './eligibility';

const EXTENSIONS: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };

@Injectable()
export class DriversService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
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
        documents: { select: { id: true, type: true, status: true, expiresAt: true, reviewNote: true, createdAt: true } },
        vehicles: true,
      },
    });
    if (!driver) throw new NotFoundException();
    const eligibility = evaluateEligibility({
      verificationStatus: driver.verificationStatus,
      suspended: driver.suspended,
      vehicleCount: driver.vehicles.length,
      documents: driver.documents,
    });
    return { ...driver, eligibility };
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
    if (dto.vehicleId) await this.ownedVehicle(userId, dto.vehicleId);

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
      // Tout nouveau document remet le dossier en file de vérification.
      await tx.driver.update({ where: { userId }, data: { verificationStatus: VerificationStatus.UNDER_REVIEW } });
      return created;
    });
    return doc;
  }

  // ---- Véhicules ----

  private async ownedVehicle(userId: string, id: string) {
    const vehicle = await this.prisma.vehicle.findFirst({ where: { id, driverId: userId } });
    if (!vehicle) throw new NotFoundException();
    return vehicle;
  }

  listVehicles(userId: string) {
    return this.prisma.vehicle.findMany({ where: { driverId: userId }, orderBy: { createdAt: 'asc' } });
  }

  async createVehicle(userId: string, dto: VehicleDto) {
    await this.requireDriver(userId);
    try {
      return await this.prisma.vehicle.create({
        data: { ...dto, plate: normalizePlate(dto.plate), driverId: userId },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Cette plaque est déjà enregistrée');
      }
      throw e;
    }
  }

  async updateVehicle(userId: string, id: string, dto: Partial<VehicleDto>) {
    await this.ownedVehicle(userId, id);
    const data = { ...dto, ...(dto.plate ? { plate: normalizePlate(dto.plate) } : {}) };
    try {
      return await this.prisma.vehicle.update({ where: { id }, data });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        throw new ConflictException('Cette plaque est déjà enregistrée');
      }
      throw e;
    }
  }

  async deleteVehicle(userId: string, id: string) {
    await this.ownedVehicle(userId, id);
    const upcoming = await this.prisma.trip.count({
      where: { vehicleId: id, status: { in: ['SCHEDULED', 'IN_PROGRESS'] } },
    });
    if (upcoming > 0) throw new ConflictException('Ce véhicule est utilisé par des trajets à venir');
    await this.prisma.vehicle.delete({ where: { id } });
  }
}

export function normalizePlate(plate: string): string {
  return plate.replace(/[\s-]+/g, ' ').trim().toUpperCase();
}
