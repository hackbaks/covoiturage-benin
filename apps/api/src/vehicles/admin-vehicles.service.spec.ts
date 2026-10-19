import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AdminVehiclesService } from './admin-vehicles.service';
import { presentTripVehicle } from './vehicle-presenter';

function build(over: { vehicle?: any; guard?: number } = {}) {
  const tx: any = {
    vehicle: { updateMany: jest.fn().mockResolvedValue({ count: over.guard ?? 1 }) },
    notification: { create: jest.fn() },
  };
  const prisma: any = {
    vehicle: {
      findUnique: jest.fn().mockResolvedValue(
        over.vehicle === undefined ? { driverId: 'u1', verification: 'PENDING', _count: { photos: 2 } } : over.vehicle,
      ),
      findMany: jest.fn().mockResolvedValue([
        { id: 'v1', plate: 'AB', driver: { user: { firstName: 'A', lastName: 'B', phone: '+229' } }, photos: [{ id: 'p1', position: 0, storageKey: 'k1' }] },
      ]),
    },
    driverDocument: { findMany: jest.fn().mockResolvedValue([{ id: 'd1', type: 'INSURANCE', status: 'SUBMITTED', expiresAt: null, storageKey: 'doc1' }]) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const storage: any = { downloadUrl: jest.fn().mockImplementation(async (k: string) => `signed:${k}`) };
  const audit: any = { record: jest.fn() };
  return { service: new AdminVehiclesService(prisma, storage, audit), prisma, tx, audit, storage };
}

describe('AdminVehiclesService.verify', () => {
  it('approuve : garde sur l’état lu, notification, audit', async () => {
    const { service, tx, audit } = build();
    await service.verify('adm', 'v1', { decision: 'approve' });
    expect(tx.vehicle.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'v1', verification: 'PENDING' }, data: expect.objectContaining({ verification: 'VERIFIED', verifiedBy: 'adm' }) }),
    );
    expect(tx.notification.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: 'VEHICLE_VERIFIED', userId: 'u1' }) }));
    expect(audit.record).toHaveBeenCalledWith('adm', 'VEHICLE_VERIFIED', { type: 'Vehicle', id: 'v1' }, { reason: null });
  });

  it('refuse sans motif', async () => {
    const { service } = build();
    await expect(service.verify('adm', 'v1', { decision: 'reject', reason: '  ' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuse avec motif : enregistre le motif et le notifie', async () => {
    const { service, tx, audit } = build();
    await service.verify('adm', 'v1', { decision: 'reject', reason: 'Plaque illisible' });
    expect(tx.vehicle.updateMany.mock.calls[0][0].data).toMatchObject({ verification: 'REJECTED', rejectionReason: 'Plaque illisible' });
    expect(tx.notification.create.mock.calls[0][0].data.payload).toEqual({ note: 'Plaque illisible' });
    expect(audit.record).toHaveBeenCalledWith('adm', 'VEHICLE_REJECTED', { type: 'Vehicle', id: 'v1' }, { reason: 'Plaque illisible' });
  });

  it('exige au moins une photo pour approuver', async () => {
    const { service } = build({ vehicle: { driverId: 'u1', verification: 'PENDING', _count: { photos: 0 } } });
    await expect(service.verify('adm', 'v1', { decision: 'approve' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ne ré-approuve pas un véhicule déjà vérifié, mais permet de le révoquer', async () => {
    const verified = { driverId: 'u1', verification: 'VERIFIED', _count: { photos: 1 } };
    await expect(build({ vehicle: verified }).service.verify('adm', 'v1', { decision: 'approve' })).rejects.toBeInstanceOf(ConflictException);
    await expect(build({ vehicle: verified }).service.verify('adm', 'v1', { decision: 'reject', reason: 'Fraude' })).resolves.toMatchObject({ verification: 'REJECTED' });
  });

  it('un seul gagne : la garde ne modifie aucune ligne (409, pas d’audit)', async () => {
    const { service, audit, tx } = build({ guard: 0 });
    await expect(service.verify('adm', 'v1', { decision: 'approve' })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.notification.create).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('signale un véhicule inconnu', async () => {
    const { service } = build({ vehicle: null });
    await expect(service.verify('adm', 'x', { decision: 'approve' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('AdminVehiclesService consultation', () => {
  it('liste la file avec des photos en liens signés', async () => {
    const { service, prisma } = build();
    const res: any = await service.pending(9999, -1);
    expect(prisma.vehicle.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100, skip: 0 }));
    expect(res[0].photos[0].url).toBe('signed:k1');
    expect(res[0].owner.firstName).toBe('A');
  });

  it('journalise la consultation du détail et signe les justificatifs', async () => {
    const { service, prisma, audit } = build();
    prisma.vehicle.findUnique.mockResolvedValue({ id: 'v1', photos: [{ id: 'p1', position: 0, storageKey: 'k1' }] });
    const res: any = await service.detail('adm', 'v1');
    expect(res.documents[0]).toMatchObject({ type: 'INSURANCE', url: 'signed:doc1' });
    expect(res.documents[0].storageKey).toBeUndefined();
    expect(audit.record).toHaveBeenCalledWith('adm', 'VEHICLE_DOCUMENTS_VIEWED', { type: 'Vehicle', id: 'v1' });
  });

  it('détail : véhicule inconnu', async () => {
    const { service } = build({ vehicle: null });
    await expect(service.detail('adm', 'x')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('presentTripVehicle', () => {
  const row: any = {
    id: 'v1', brand: 'Toyota', model: 'Yaris', color: 'Blanc', plate: 'AB 1', seats: 4, verification: 'VERIFIED',
    photos: [{ storageKey: 'a' }, { storageKey: 'b' }],
  };
  const storage = { downloadUrl: async (k: string) => `signed:${k}` };

  it('masque la plaque, signe les photos et affiche le badge', async () => {
    const res: any = await presentTripVehicle(storage, row, false);
    expect(res.plate).toBeUndefined();
    expect(res.verified).toBe(true);
    expect(res.photos).toEqual(['signed:a', 'signed:b']);
    expect(res.verification).toBeUndefined();
  });
  it('montre la plaque aux personnes autorisées', async () => {
    expect(((await presentTripVehicle(storage, row, true)) as any).plate).toBe('AB 1');
  });
  it('n’expose aucune photo sans stockage et n’affiche pas le badge d’un véhicule en attente', async () => {
    const res: any = await presentTripVehicle(undefined, { ...row, verification: 'PENDING' }, false);
    expect(res.photos).toEqual([]);
    expect(res.verified).toBe(false);
  });
});

describe('AdminVehiclesService : séparation des rôles et données personnelles', () => {
  it('refuse qu’un administrateur décide du véhicule dont il est propriétaire', async () => {
    const { service, tx } = build();
    await expect(service.verify('u1', 'v1', { decision: 'approve' })).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.verify('u1', 'v1', { decision: 'reject', reason: 'x' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.vehicle.updateMany).not.toHaveBeenCalled();
  });

  it('masque le téléphone du propriétaire dans la file', async () => {
    const { service } = build();
    const res: any = await service.pending();
    expect(res[0].owner.phone).not.toBe('+229');
    expect(res[0].owner.phone).toMatch(/••/);
  });
});
