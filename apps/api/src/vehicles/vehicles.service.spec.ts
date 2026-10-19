import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { VehiclesService } from './vehicles.service';

const vehicle = (over: Record<string, unknown> = {}) => ({
  id: 'v1',
  driverId: 'u1',
  plate: 'AB 1234 RB',
  brand: 'Toyota',
  model: 'Yaris',
  color: 'Blanc',
  seats: 4,
  active: true,
  verification: 'PENDING',
  rejectionReason: null,
  verifiedAt: null,
  verifiedBy: null,
  createdAt: new Date(),
  ...over,
});

function build(over: { vehicle?: any; admin?: number; bookings?: number; existing?: any[]; head?: boolean; upcoming?: number; updated?: number; remaining?: number } = {}) {
  const tx: any = {
    $queryRaw: jest.fn(),
    vehiclePhoto: {
      findMany: jest.fn().mockResolvedValue(over.existing ?? []),
      createMany: jest.fn(),
    },
    vehicle: { update: jest.fn(), updateMany: jest.fn() },
  };
  tx.vehiclePhoto.delete = jest.fn();
  tx.vehiclePhoto.count = jest.fn().mockResolvedValue(over.remaining ?? 1);
  const prisma: any = {
    driver: { findUnique: jest.fn().mockResolvedValue({ userId: 'u1' }) },
    vehicle: {
      findFirst: jest.fn().mockResolvedValue(over.vehicle === undefined ? vehicle() : over.vehicle),
      findUnique: jest.fn().mockResolvedValue(over.vehicle === undefined ? { ...vehicle(), photos: [], _count: { photos: 0 } } : over.vehicle),
      findUniqueOrThrow: jest.fn().mockResolvedValue(vehicle()),
      create: jest.fn().mockImplementation(async ({ data }: any) => vehicle(data)),
      updateMany: jest.fn().mockResolvedValue({ count: over.updated ?? 1 }),
      delete: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
    },
    vehiclePhoto: { findMany: jest.fn().mockResolvedValue([]), findFirst: jest.fn(), delete: jest.fn() },
    adminRole: { count: jest.fn().mockResolvedValue(over.admin ?? 0) },
    booking: { count: jest.fn().mockResolvedValue(over.bookings ?? 0) },
    trip: { count: jest.fn().mockResolvedValue(over.upcoming ?? 0) },
    driverDocument: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const storage: any = {
    headValidated: jest.fn().mockResolvedValue(over.head ?? true),
    createUpload: jest.fn().mockResolvedValue({ url: 'u', fields: {}, expiresInSeconds: 300 }),
    downloadUrl: jest.fn().mockImplementation(async (k: string) => `signed:${k}`),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const audit: any = { record: jest.fn() };
  return { service: new VehiclesService(prisma, storage, audit), prisma, tx, storage, audit };
}

describe('VehiclesService.create', () => {
  it('normalise la plaque et écrit la piste d’audit', async () => {
    const { service, prisma, audit } = build();
    await service.create('u1', { plate: 'ab-1234-rb', brand: 'Toyota', model: 'Yaris', color: 'Blanc', seats: 4 });
    expect(prisma.vehicle.create.mock.calls[0][0].data.plate).toBe('AB 1234 RB');
    expect(audit.record).toHaveBeenCalledWith('u1', 'VEHICLE_CREATED', { type: 'Vehicle', id: 'v1' }, expect.objectContaining({ plate: 'AB 1234 RB' }));
  });

  it('signale une plaque déjà enregistrée (409)', async () => {
    const { service, prisma } = build();
    prisma.vehicle.create.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }));
    await expect(service.create('u1', { plate: 'ab 1', brand: 'a', model: 'b', color: 'c', seats: 3 })).rejects.toBeInstanceOf(ConflictException);
  });

  it('exige le mode conducteur', async () => {
    const { service, prisma } = build();
    prisma.driver.findUnique.mockResolvedValue(null);
    await expect(service.create('u1', { plate: 'ab 1', brand: 'a', model: 'b', color: 'c', seats: 3 })).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('VehiclesService.get', () => {
  const withPhotos = vehicle({ photos: [{ id: 'p1', storageKey: 'vehicles/u1/v1/a.jpg', position: 0 }] });

  it('donne tout au propriétaire', async () => {
    const { service } = build({ vehicle: withPhotos });
    const res: any = await service.get('u1', 'v1');
    expect(res.plate).toBe('AB 1234 RB');
    expect(res.verification).toBe('PENDING');
    expect(res.photos[0].url).toBe('signed:vehicles/u1/v1/a.jpg');
  });

  it('donne tout à un administrateur', async () => {
    const { service } = build({ vehicle: withPhotos, admin: 1 });
    expect(((await service.get('adm', 'v1')) as any).plate).toBe('AB 1234 RB');
  });

  it('masque la plaque et les champs internes aux autres', async () => {
    const { service } = build({ vehicle: withPhotos });
    const res: any = await service.get('tiers', 'v1');
    expect(res.plate).toBeUndefined();
    expect(res.rejectionReason).toBeUndefined();
    expect(res.driverId).toBeUndefined();
    expect(res).toMatchObject({ brand: 'Toyota', verified: false });
  });

  it('montre la plaque à un passager accepté sur un trajet de ce véhicule', async () => {
    const { service } = build({ vehicle: withPhotos, bookings: 1 });
    expect(((await service.get('pax', 'v1')) as any).plate).toBe('AB 1234 RB');
  });

  it('affiche le badge d’un véhicule vérifié', async () => {
    const { service } = build({ vehicle: { ...withPhotos, verification: 'VERIFIED' } });
    expect(((await service.get('tiers', 'v1')) as any).verified).toBe(true);
  });

  it('signale un véhicule inconnu', async () => {
    const { service, prisma } = build();
    prisma.vehicle.findUnique.mockResolvedValue(null);
    await expect(service.get('u1', 'x')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('VehiclesService.verification', () => {
  const row = { driverId: 'u1', verification: 'REJECTED', rejectionReason: 'Photo floue', verifiedAt: null, _count: { photos: 2 } };
  it('montre le détail au propriétaire', async () => {
    const { service } = build({ vehicle: row });
    expect(await service.verification('u1', 'v1')).toMatchObject({ verification: 'REJECTED', rejectionReason: 'Photo floue', photoCount: 2 });
  });
  it('cache l’existence du véhicule aux tiers', async () => {
    const { service } = build({ vehicle: row });
    await expect(service.verification('tiers', 'v1')).rejects.toBeInstanceOf(NotFoundException);
  });
  it('signale un véhicule inconnu', async () => {
    const { service, prisma } = build();
    prisma.vehicle.findUnique.mockResolvedValue(null);
    await expect(service.verification('u1', 'x')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('VehiclesService.update', () => {
  it('refuse de changer la plaque d’un véhicule vérifié', async () => {
    const { service, prisma } = build({ vehicle: vehicle({ verification: 'VERIFIED' }) });
    await expect(service.update('u1', 'v1', { plate: 'ZZ 1' })).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.vehicle.updateMany).not.toHaveBeenCalled();
  });

  it('remet un véhicule vérifié en attente quand la couleur change, avec audit', async () => {
    const { service, prisma, audit } = build({ vehicle: vehicle({ verification: 'VERIFIED', verifiedAt: new Date() }) });
    await service.update('u1', 'v1', { color: 'Rouge' });
    const call = prisma.vehicle.updateMany.mock.calls[0][0];
    expect(call.data).toMatchObject({ color: 'Rouge', verification: 'PENDING', verifiedAt: null, verifiedBy: null });
    expect(call.where).toMatchObject({ verification: 'VERIFIED' });
    expect(audit.record).toHaveBeenCalledWith('u1', 'VEHICLE_UPDATED', { type: 'Vehicle', id: 'v1' }, expect.objectContaining({ backToPending: true }));
  });

  it('désactive sans toucher à la vérification, avec un audit dédié', async () => {
    const { service, prisma, audit } = build({ vehicle: vehicle({ verification: 'VERIFIED' }) });
    await service.update('u1', 'v1', { active: false });
    const call = prisma.vehicle.updateMany.mock.calls[0][0];
    expect(call.data).toEqual({ active: false });
    expect(call.where.verification).toBeUndefined();
    expect(audit.record).toHaveBeenCalledWith('u1', 'VEHICLE_DEACTIVATED', { type: 'Vehicle', id: 'v1' }, expect.anything());
  });

  it('journalise la réactivation', async () => {
    const { service, audit } = build({ vehicle: vehicle({ active: false }) });
    await service.update('u1', 'v1', { active: true });
    expect(audit.record).toHaveBeenCalledWith('u1', 'VEHICLE_REACTIVATED', expect.anything(), expect.anything());
  });

  it('ne fait rien quand rien ne change', async () => {
    const { service, prisma, audit } = build();
    await service.update('u1', 'v1', { brand: 'Toyota' });
    expect(prisma.vehicle.updateMany).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('signale la course perdue contre une vérification (409)', async () => {
    const { service } = build({ vehicle: vehicle({ verification: 'REJECTED' }), updated: 0 });
    await expect(service.update('u1', 'v1', { plate: 'ZZ 1' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('traduit un doublon de plaque en 409', async () => {
    const { service, prisma } = build();
    prisma.vehicle.updateMany.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }));
    await expect(service.update('u1', 'v1', { plate: 'ZZ 1' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuse le véhicule d’un autre conducteur (404)', async () => {
    const { service } = build({ vehicle: null });
    await expect(service.update('u1', 'v1', { color: 'Rouge' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('VehiclesService.remove', () => {
  it('refuse avec des trajets à venir', async () => {
    const { service, prisma } = build({ upcoming: 1 });
    await expect(service.remove('u1', 'v1')).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.vehicle.delete).not.toHaveBeenCalled();
  });
  it('supprime la ligne, les photos du stockage et écrit l’audit', async () => {
    const { service, prisma, storage, audit } = build();
    prisma.vehiclePhoto.findMany.mockResolvedValue([{ storageKey: 'vehicles/u1/v1/a.jpg' }]);
    await service.remove('u1', 'v1');
    expect(prisma.vehicle.delete).toHaveBeenCalled();
    expect(storage.delete).toHaveBeenCalledWith('vehicles/u1/v1/a.jpg');
    expect(audit.record).toHaveBeenCalledWith('u1', 'VEHICLE_DELETED', { type: 'Vehicle', id: 'v1' }, expect.anything());
  });
  it('un échec de stockage n’annule pas la suppression', async () => {
    const { service, prisma, storage } = build();
    prisma.vehiclePhoto.findMany.mockResolvedValue([{ storageKey: 'k' }]);
    storage.delete.mockRejectedValue(new Error('panne'));
    await expect(service.remove('u1', 'v1')).resolves.toBeUndefined();
  });
});

describe('VehiclesService photos', () => {
  const key = (n: number) => `vehicles/u1/v1/0000000${n}-0000-4000-8000-000000000000.jpg`;

  it('crée une URL d’envoi sous le préfixe du véhicule, images seulement', async () => {
    const { service } = build();
    expect((await service.createPhotoUpload('u1', 'v1', 'image/png')).key).toMatch(/^vehicles\/u1\/v1\/.+\.png$/);
    await expect(service.createPhotoUpload('u1', 'v1', 'application/pdf')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('enregistre les photos confirmées, positions à la suite', async () => {
    const { service, tx, audit } = build({ existing: [{ storageKey: key(0), position: 0 }] });
    await service.addPhotos('u1', 'v1', [key(1), key(2)]);
    expect(tx.vehiclePhoto.createMany.mock.calls[0][0].data.map((d: any) => d.position)).toEqual([1, 2]);
    expect(audit.record).toHaveBeenCalledWith('u1', 'VEHICLE_PHOTOS_ADDED', { type: 'Vehicle', id: 'v1' }, { count: 2 });
  });

  it('refuse plus de 5 photos au total', async () => {
    const existing = [0, 1, 2, 3].map((n) => ({ storageKey: key(n), position: n }));
    const { service, tx } = build({ existing });
    await expect(service.addPhotos('u1', 'v1', [key(8), key(9)])).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.vehiclePhoto.createMany).not.toHaveBeenCalled();
  });

  it('refuse une clé hors du préfixe du véhicule', async () => {
    const { service, storage } = build();
    await expect(service.addPhotos('u1', 'v1', ['vehicles/u2/v1/a.jpg'])).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.headValidated).not.toHaveBeenCalled();
  });

  it('refuse un fichier absent ou d’un type non image', async () => {
    const { service } = build({ head: false });
    await expect(service.addPhotos('u1', 'v1', [key(1)])).rejects.toBeInstanceOf(BadRequestException);
  });

  it('vérifie les photos avec les seuls types image', async () => {
    const { service, storage } = build();
    await service.addPhotos('u1', 'v1', [key(1)]);
    expect(storage.headValidated).toHaveBeenCalledWith(key(1), ['image/jpeg', 'image/png']);
  });

  it('refuse une photo déjà enregistrée', async () => {
    const { service } = build({ existing: [{ storageKey: key(1), position: 0 }] });
    await expect(service.addPhotos('u1', 'v1', [key(1)])).rejects.toBeInstanceOf(ConflictException);
  });

  it('remet un véhicule refusé ou vérifié en file de vérification quand il reçoit des photos', async () => {
    for (const verification of ['REJECTED', 'VERIFIED']) {
      const { service, tx } = build({ vehicle: vehicle({ verification }) });
      await service.addPhotos('u1', 'v1', [key(1)]);
      expect(tx.vehicle.updateMany).toHaveBeenCalledWith({
        where: { id: 'v1', verification: { in: ['REJECTED', 'VERIFIED'] } },
        data: { verification: 'PENDING', rejectionReason: null, verifiedAt: null, verifiedBy: null },
      });
    }
  });

  it('refuse une clé qui n’a pas la forme exacte des clés d’envoi', async () => {
    const { service, storage } = build();
    for (const k of ['vehicles/u1/v1/../v2/a.jpg', 'vehicles/u1/v1/sous/x.jpg', 'vehicles/u1/v1/a.jpg']) {
      await expect(service.addPhotos('u1', 'v1', [k])).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(storage.headValidated).not.toHaveBeenCalled();
  });

  it('supprime une photo : ligne d’abord (transaction), fichier ensuite, avec audit', async () => {
    const { service, prisma, tx, storage, audit } = build();
    const order: string[] = [];
    tx.vehiclePhoto.delete.mockImplementation(async () => void order.push('db'));
    storage.delete.mockImplementation(async () => void order.push('file'));
    prisma.vehiclePhoto.findFirst.mockResolvedValue({ id: 'p1', storageKey: key(1) });
    await service.removePhoto('u1', 'v1', 'p1');
    expect(order).toEqual(['db', 'file']);
    expect(storage.delete).toHaveBeenCalledWith(key(1));
    expect(tx.vehiclePhoto.delete).toHaveBeenCalledWith({ where: { id: 'p1' } });
    expect(tx.vehicle.updateMany).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith('u1', 'VEHICLE_PHOTO_REMOVED', { type: 'Vehicle', id: 'v1' }, { photoId: 'p1' });
  });

  it('supprimer la dernière photo d’un véhicule vérifié le remet en file de vérification', async () => {
    const { service, prisma, tx } = build({ remaining: 0 });
    prisma.vehiclePhoto.findFirst.mockResolvedValue({ id: 'p1', storageKey: key(1) });
    await service.removePhoto('u1', 'v1', 'p1');
    expect(tx.vehicle.updateMany).toHaveBeenCalledWith({
      where: { id: 'v1', verification: 'VERIFIED' },
      data: { verification: 'PENDING', verifiedAt: null, verifiedBy: null },
    });
  });

  it('un échec de stockage à la suppression d’une photo n’annule pas la suppression', async () => {
    const { service, prisma, storage } = build();
    prisma.vehiclePhoto.findFirst.mockResolvedValue({ id: 'p1', storageKey: key(1) });
    storage.delete.mockRejectedValue(new Error('panne'));
    await expect(service.removePhoto('u1', 'v1', 'p1')).resolves.toBeUndefined();
  });

  it('signale une photo inconnue', async () => {
    const { service, prisma } = build();
    prisma.vehiclePhoto.findFirst.mockResolvedValue(null);
    await expect(service.removePhoto('u1', 'v1', 'p9')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('VehiclesService.list', () => {
  it('liste les véhicules du conducteur', async () => {
    const { service, prisma } = build();
    await service.list('u1');
    expect(prisma.vehicle.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { driverId: 'u1' } }));
  });
});

describe('VehiclesService : détail réservé aux rôles de vérification', () => {
  it('un administrateur sans rôle de vérification (support, finance) ne voit que la vue publique', async () => {
    const { service, prisma } = build({ admin: 0 });
    const res: any = await service.get('support', 'v1');
    expect(res.plate).toBeUndefined();
    expect(prisma.adminRole.count).toHaveBeenCalledWith({ where: { userId: 'support', role: { in: ['VERIFICATION', 'SUPER_ADMIN'] } } });
  });
});
