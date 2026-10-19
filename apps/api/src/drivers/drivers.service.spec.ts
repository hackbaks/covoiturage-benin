import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { DriversService, normalizePlate } from './drivers.service';
import { AdminDriversService } from '../admin/admin-drivers.service';

function prismaMock(overrides: Record<string, any> = {}) {
  return {
    driver: { findUnique: jest.fn().mockResolvedValue({ userId: 'u1' }), update: jest.fn() },
    vehicle: { create: jest.fn(), findFirst: jest.fn() },
    driverDocument: { create: jest.fn(), updateMany: jest.fn(), findFirst: jest.fn().mockResolvedValue(null) },
    $transaction: jest.fn(async (fn: any) => fn(overrides.tx ?? {})),
    ...overrides,
  } as any;
}

describe('normalizePlate', () => {
  it('met en majuscules et uniformise les séparateurs', () => {
    expect(normalizePlate(' ab-1234   rb ')).toBe('AB 1234 RB');
  });
});

describe('DriversService', () => {
  it('refuse une clé de stockage appartenant à un autre utilisateur', async () => {
    const storage: any = { headValidated: jest.fn().mockResolvedValue(true) };
    const service = new DriversService(prismaMock(), storage);
    await expect(
      service.registerDocument('u1', { type: 'ID_CARD', storageKey: 'drivers/autre/x.jpg' } as any),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.headValidated).not.toHaveBeenCalled();
  });

  it("refuse un document dont le fichier n'a pas été envoyé", async () => {
    const storage: any = { headValidated: jest.fn().mockResolvedValue(false) };
    const service = new DriversService(prismaMock(), storage);
    await expect(
      service.registerDocument('u1', { type: 'ID_CARD', storageKey: 'drivers/u1/00000000-0000-4000-8000-000000000000.jpg' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('remet le dossier en vérification à chaque nouveau document', async () => {
    const tx = {
      driverDocument: { create: jest.fn().mockResolvedValue({ id: 'd1' }) },
      driver: { update: jest.fn() },
    };
    const storage: any = { headValidated: jest.fn().mockResolvedValue(true) };
    const service = new DriversService(prismaMock({ tx }), storage);
    await service.registerDocument('u1', { type: 'ID_CARD', storageKey: 'drivers/u1/00000000-0000-4000-8000-000000000000.jpg' } as any);
    expect(tx.driver.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { verificationStatus: 'UNDER_REVIEW' } }),
    );
  });

  it('refuse un fichier déjà enregistré (409)', async () => {
    const prisma = prismaMock();
    prisma.driverDocument.findFirst.mockResolvedValue({ id: 'd0' });
    const storage: any = { headValidated: jest.fn().mockResolvedValue(true) };
    await expect(
      new DriversService(prisma, storage).registerDocument('u1', { type: 'ID_CARD', storageKey: 'drivers/u1/00000000-0000-4000-8000-000000000000.jpg' } as any),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuse de rattacher une pièce personnelle à un véhicule', async () => {
    const storage: any = { headValidated: jest.fn().mockResolvedValue(true) };
    await expect(
      new DriversService(prismaMock(), storage).registerDocument('u1', {
        type: 'ID_CARD',
        storageKey: 'drivers/u1/00000000-0000-4000-8000-000000000000.jpg',
        vehicleId: 'v1',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('accepte un contrôle technique rattaché à un véhicule sans retirer le statut du conducteur', async () => {
    const tx = {
      driverDocument: { create: jest.fn().mockResolvedValue({ id: 'd1' }) },
      driver: { update: jest.fn() },
    };
    const prisma = prismaMock({ tx });
    prisma.vehicle.findFirst.mockResolvedValue({ id: 'v1' });
    const storage: any = { headValidated: jest.fn().mockResolvedValue(true) };
    await new DriversService(prisma, storage).registerDocument('u1', {
      type: 'TECHNICAL_INSPECTION',
      storageKey: 'drivers/u1/00000000-0000-4000-8000-000000000000.jpg',
      vehicleId: 'v1',
    } as any);
    expect(tx.driverDocument.create).toHaveBeenCalled();
    expect(tx.driver.update).not.toHaveBeenCalled();
  });

  it('refuse un véhicule qui n’appartient pas au conducteur', async () => {
    const prisma = prismaMock();
    prisma.vehicle.findFirst.mockResolvedValue(null);
    const storage: any = { headValidated: jest.fn().mockResolvedValue(true) };
    await expect(
      new DriversService(prisma, storage).registerDocument('u1', {
        type: 'INSURANCE',
        storageKey: 'drivers/u1/00000000-0000-4000-8000-000000000000.jpg',
        vehicleId: 'v9',
      } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it("refuse l'accès conducteur sans avoir activé le mode conducteur", async () => {
    const prisma = prismaMock();
    prisma.driver.findUnique.mockResolvedValue(null);
    await expect(new DriversService(prisma, {} as any).createUploadUrl('u1', 'image/png')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});

describe('AdminDriversService.review', () => {
  const docs = (type: string) => ({ id: type, type, expiresAt: null, status: 'UNDER_REVIEW' });
  function build(driver: any) {
    const prisma: any = {
      driver: { findUnique: jest.fn().mockResolvedValue(driver), updateMany: jest.fn().mockResolvedValue({ count: 1 }), findUniqueOrThrow: jest.fn().mockResolvedValue({}) },
      driverDocument: { updateMany: jest.fn(), findMany: jest.fn().mockResolvedValue((driver.documents ?? []).map((d: any) => ({ id: d.id }))) },
      notification: { create: jest.fn() },
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
    };
    const audit: any = { record: jest.fn() };
    return { service: new AdminDriversService(prisma, {} as any, audit), prisma, audit };
  }

  it('exige un motif pour un refus', async () => {
    const { service } = build({ documents: [], vehicles: [] });
    await expect(service.review('a1', 'u1', { decision: 'REJECTED' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuse de valider un dossier incomplet', async () => {
    const { service, audit } = build({ documents: [docs('ID_CARD')], vehicles: [{ id: 'v' }] });
    await expect(service.review('a1', 'u1', { decision: 'VERIFIED' })).rejects.toBeInstanceOf(BadRequestException);
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('valide un dossier complet et journalise la décision', async () => {
    const { service, audit } = build({
      documents: [docs('ID_CARD'), docs('DRIVING_LICENSE')],
      vehicles: [{ id: 'v' }],
      suspended: false,
    });
    await service.review('a1', 'u1', { decision: 'VERIFIED' });
    expect(audit.record).toHaveBeenCalledWith('a1', 'DRIVER_VERIFIED', { type: 'Driver', id: 'u1' }, { note: null });
  });
});
