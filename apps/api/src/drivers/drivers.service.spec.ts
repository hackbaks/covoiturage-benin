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
      service.registerDocument('u1', { type: 'ID_CARD', storageKey: 'drivers/u1/x.jpg' } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('remet le dossier en vérification à chaque nouveau document', async () => {
    const tx = {
      driverDocument: { create: jest.fn().mockResolvedValue({ id: 'd1' }) },
      driver: { update: jest.fn() },
    };
    const storage: any = { headValidated: jest.fn().mockResolvedValue(true) };
    const service = new DriversService(prismaMock({ tx }), storage);
    await service.registerDocument('u1', { type: 'ID_CARD', storageKey: 'drivers/u1/x.jpg' } as any);
    expect(tx.driver.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { verificationStatus: 'UNDER_REVIEW' } }),
    );
  });

  it('refuse un fichier déjà enregistré (409)', async () => {
    const prisma = prismaMock();
    prisma.driverDocument.findFirst.mockResolvedValue({ id: 'd0' });
    const storage: any = { headValidated: jest.fn().mockResolvedValue(true) };
    await expect(
      new DriversService(prisma, storage).registerDocument('u1', { type: 'ID_CARD', storageKey: 'drivers/u1/x.jpg' } as any),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuse de rattacher une pièce personnelle à un véhicule', async () => {
    const storage: any = { headValidated: jest.fn().mockResolvedValue(true) };
    await expect(
      new DriversService(prismaMock(), storage).registerDocument('u1', {
        type: 'ID_CARD',
        storageKey: 'drivers/u1/x.jpg',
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
      storageKey: 'drivers/u1/x.jpg',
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
        storageKey: 'drivers/u1/x.jpg',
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
  const docs = (type: string) => ({ type, expiresAt: null, status: 'UNDER_REVIEW' });
  function build(driver: any) {
    const prisma: any = {
      driver: { findUnique: jest.fn().mockResolvedValue(driver), update: jest.fn().mockResolvedValue({}) },
      driverDocument: { updateMany: jest.fn() },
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

describe('AdminDriversService : politique de vérification, statut et cause de suspension', () => {
  const doc = (type: string) => ({ type, expiresAt: null, status: 'UNDER_REVIEW', vehicleId: null });
  function build(driver: any, requirements: any = { version: 3, driver: ['ID_CARD', 'DRIVING_LICENSE'] }) {
    const prisma: any = {
      driver: { findUnique: jest.fn().mockResolvedValue(driver), update: jest.fn().mockResolvedValue({}), findMany: jest.fn() },
      driverDocument: { updateMany: jest.fn() },
      notification: { create: jest.fn() },
      $transaction: jest.fn(async (fn: any) => fn(prisma)),
    };
    const settings: any = { documentRequirements: jest.fn().mockResolvedValue(requirements) };
    const audit: any = { record: jest.fn() };
    return { service: new AdminDriversService(prisma, {} as any, audit, settings), prisma, settings };
  }
  const complete = { documents: [doc('ID_CARD'), doc('DRIVING_LICENSE')], vehicles: [{ id: 'v' }], user: { countryId: 'bj' }, suspended: true, suspendedFor: 'DOCUMENT_EXPIRED' };

  it('enregistre la version de la politique appliquée et lève la suspension à l’approbation', async () => {
    const { service, prisma, settings } = build(complete);
    await service.review('a1', 'u1', { decision: 'VERIFIED' });
    expect(settings.documentRequirements).toHaveBeenCalledWith('bj');
    expect(prisma.driver.update.mock.calls[0][0].data).toMatchObject({ verificationStatus: 'VERIFIED', verifiedPolicyVersion: 3, suspended: false, suspendedFor: null, suspendedAt: null, suspensionReason: null });
  });

  it('un refus n’enregistre aucune version et garde la suspension en cours', async () => {
    const { service, prisma } = build(complete);
    await service.review('a1', 'u1', { decision: 'REJECTED', note: 'Pièce illisible' });
    const data = prisma.driver.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ verifiedPolicyVersion: null, suspended: true, suspendedFor: 'DOCUMENT_EXPIRED' });
    // La suspension en cours garde sa date et son motif : le refus ne les efface pas.
    expect(data).not.toHaveProperty('suspendedAt');
    expect(data).not.toHaveProperty('suspensionReason');
  });

  it('applique les pièces personnelles exigées par le pays', async () => {
    const passport = { version: 2, driver: ['PASSPORT'] };
    await expect(build(complete, passport).service.review('a1', 'u1', { decision: 'VERIFIED' })).rejects.toBeInstanceOf(BadRequestException);
    const ok = build({ ...complete, documents: [doc('PASSPORT')] }, passport);
    await ok.service.review('a1', 'u1', { decision: 'VERIFIED' });
    expect(ok.prisma.driver.update.mock.calls[0][0].data.verifiedPolicyVersion).toBe(2);
  });

  it('l’approbation d’un conducteur ne dépend pas des pièces de ses véhicules', async () => {
    const withVehicleDoc = { ...complete, documents: [...complete.documents, { type: 'INSURANCE', expiresAt: new Date(Date.now() - 1000), status: 'REJECTED', vehicleId: 'v' }] };
    await expect(build(withVehicleDoc).service.review('a1', 'u1', { decision: 'VERIFIED' })).resolves.toBeDefined();
  });

  it('la suspension par un administrateur enregistre sa cause, la réactivation l’efface', async () => {
    const { service, prisma } = build({ userId: 'u1' });
    await service.setSuspended('a1', 'u1', true, 'Plainte');
    expect(prisma.driver.update.mock.calls[0][0].data).toEqual({ suspended: true, suspendedFor: 'ADMIN', suspendedAt: expect.any(Date), suspensionReason: 'Plainte' });
    await service.setSuspended('a1', 'u1', false);
    expect(prisma.driver.update.mock.calls[1][0].data).toEqual({ suspended: false, suspendedFor: null, suspendedAt: null, suspensionReason: null });
  });

  it('la liste et le détail exposent le statut du cahier des charges', async () => {
    const { service, prisma } = build({});
    prisma.driver.findMany.mockResolvedValue([
      { userId: 'a', verificationStatus: 'SUBMITTED', suspended: false, suspendedFor: null, createdAt: 1, user: {}, _count: { documents: 0 } },
      { userId: 'b', verificationStatus: 'VERIFIED', suspended: true, suspendedFor: 'DOCUMENT_EXPIRED', createdAt: 2, user: {}, _count: { documents: 2 } },
      { userId: 'c', verificationStatus: 'TO_COMPLETE', suspended: false, suspendedFor: null, createdAt: 3, user: {}, _count: { documents: 2 } },
    ]);
    const rows = await service.list(undefined);
    expect(rows.map((r: any) => [r.userId, r.status, r.complementsRequested])).toEqual([
      ['a', 'DRAFT', false], ['b', 'EXPIRED', false], ['c', 'PENDING_REVIEW', true],
    ]);
    expect(rows.every((r: any) => r._count === undefined)).toBe(true);
  });
});

describe('DriversService.requirements', () => {
  it('lit les pièces exigées dans le pays de l’utilisateur', async () => {
    const prisma: any = { user: { findUniqueOrThrow: jest.fn().mockResolvedValue({ countryId: 'ci' }) } };
    const settings: any = { documentRequirements: jest.fn().mockResolvedValue({ version: 2, driver: ['PASSPORT'], vehicle: ['INSURANCE'], expiryRequired: [], extra: 1 }) };
    const r = await new DriversService(prisma, {} as any, settings).requirements('u1');
    expect(settings.documentRequirements).toHaveBeenCalledWith('ci');
    expect(r).toEqual({ version: 2, driver: ['PASSPORT'], vehicle: ['INSURANCE'], expiryRequired: [] });
  });
  it('sans service de réglages : valeurs par défaut', async () => {
    const prisma: any = { user: { findUniqueOrThrow: jest.fn().mockResolvedValue({ countryId: 'bj' }) } };
    expect(await new DriversService(prisma, {} as any).requirements('u1')).toMatchObject({ version: 1, driver: ['ID_CARD', 'DRIVING_LICENSE'] });
  });
});
