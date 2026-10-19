import { ConflictException, ForbiddenException } from '@nestjs/common';
import { UsersService } from './users.service';

const FILE = '33333333-3333-4333-8333-333333333333';

function build(counts: { trips: number; bookings: number }, authAgeMs = 60_000) {
  const order: string[] = [];
  const tx: any = {
    trip: { count: jest.fn().mockResolvedValue(counts.trips) },
    booking: { count: jest.fn().mockResolvedValue(counts.bookings) },
    driverDocument: { findMany: jest.fn().mockResolvedValue([{ storageKey: 'drivers/u1/a.jpg' }]), deleteMany: jest.fn() },
    identityVerification: { findMany: jest.fn().mockResolvedValue([{ storageKey: 'identity/u1/id.jpg' }]), deleteMany: jest.fn() },
    vehiclePhoto: { findMany: jest.fn().mockResolvedValue([{ storageKey: 'vehicles/u1/v1/p.jpg' }]), deleteMany: jest.fn() },
    vehicle: { findMany: jest.fn().mockResolvedValue([{ id: 'v1' }, { id: 'v2' }]), update: jest.fn() },
    user: { findUnique: jest.fn().mockResolvedValue({ photoKey: 'users/u1/p.jpg' }), update: jest.fn() },
    authSession: { updateMany: jest.fn() },
    deviceToken: { deleteMany: jest.fn() },
    notification: { deleteMany: jest.fn() },
    savedSearch: { deleteMany: jest.fn() },
    payoutAccount: { deleteMany: jest.fn() },
    review: { updateMany: jest.fn() },
    driver: { updateMany: jest.fn() },
    auditLog: { create: jest.fn() },
  };
  tx.user.update.mockImplementation(async () => void order.push('db'));
  const prisma: any = {
    authSession: { findUnique: jest.fn().mockResolvedValue({ authenticatedAt: new Date(Date.now() - authAgeMs) }) },
    user: { update: jest.fn() },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const storage: any = { delete: jest.fn(async () => void order.push('file')) };
  return { service: new UsersService(prisma, storage), prisma, tx, storage, order };
}

describe('UsersService.deleteAccount', () => {
  it('exige une authentification récente', async () => {
    const { service, prisma, storage } = build({ trips: 0, bookings: 0 }, 11 * 60_000);
    await expect(service.deleteAccount('u1', 's1')).rejects.toMatchObject({ response: { code: 'REAUTH_REQUIRED' } });
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it('refuse sans session connue', async () => {
    const { service, prisma } = build({ trips: 0, bookings: 0 });
    prisma.authSession.findUnique.mockResolvedValue(null);
    await expect(service.deleteAccount('u1', 's1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('refuse avec un trajet ou une réservation à venir, vérifié DANS la transaction, sans rien écrire', async () => {
    const { service, tx, storage } = build({ trips: 1, bookings: 0 });
    await expect(service.deleteAccount('u1', 's1')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(tx.payoutAccount.deleteMany).not.toHaveBeenCalled();
    expect(storage.delete).not.toHaveBeenCalled();
    const { service: s2, tx: tx2 } = build({ trips: 0, bookings: 2 });
    await expect(s2.deleteAccount('u1', 's1')).rejects.toBeInstanceOf(ConflictException);
    expect(tx2.user.update).not.toHaveBeenCalled();
  });

  it('efface les données personnelles liées dans la même transaction', async () => {
    const { service, tx } = build({ trips: 0, bookings: 0 });
    await service.deleteAccount('u1', 's1');
    for (const m of [tx.payoutAccount, tx.savedSearch, tx.notification, tx.deviceToken, tx.identityVerification, tx.driverDocument, tx.vehiclePhoto]) {
      expect(m.deleteMany).toHaveBeenCalled();
    }
    expect(tx.authSession.updateMany).toHaveBeenCalled();
    expect(tx.payoutAccount.deleteMany).toHaveBeenCalledWith({ where: { userId: 'u1' } });
  });

  it('dépersonnalise les véhicules : plaque remplacée par un jeton aléatoire unique, marque, modèle et couleur vidés', async () => {
    const { service, tx } = build({ trips: 0, bookings: 0 });
    await service.deleteAccount('u1', 's1');
    expect(tx.vehicle.update).toHaveBeenCalledTimes(2);
    const plates = tx.vehicle.update.mock.calls.map(([a]: any) => a.data.plate);
    expect(new Set(plates).size).toBe(2);
    for (const p of plates) expect(p).toMatch(/^deleted-[0-9a-f-]{36}$/);
    expect(tx.vehicle.update.mock.calls[0][0].data).toMatchObject({ brand: '', model: '', color: '', active: false });
  });

  it('anonymise les commentaires rédigés et les motifs de contestation', async () => {
    const { service, tx } = build({ trips: 0, bookings: 0 });
    await service.deleteAccount('u1', 's1');
    expect(tx.review.updateMany).toHaveBeenCalledWith({ where: { authorId: 'u1' }, data: { comment: null } });
    expect(tx.review.updateMany).toHaveBeenCalledWith({ where: { targetId: 'u1' }, data: { disputeReason: null } });
  });

  it('anonymise le compte', async () => {
    const { service, tx } = build({ trips: 0, bookings: 0 });
    await service.deleteAccount('u1', 's1');
    const data = tx.user.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: 'DELETED', firstName: null, lastName: null, photoKey: null });
    expect(data.phone).toMatch(/^deleted-/);
    expect(tx.auditLog.create).toHaveBeenCalled();
  });

  it('supprime les fichiers APRÈS la base, tous (pièces, identité, photos véhicule, profil)', async () => {
    const { service, storage, order } = build({ trips: 0, bookings: 0 });
    await service.deleteAccount('u1', 's1');
    expect(order[0]).toBe('db');
    expect(order.slice(1).every((o) => o === 'file')).toBe(true);
    for (const k of ['drivers/u1/a.jpg', 'users/u1/p.jpg', 'identity/u1/id.jpg', 'vehicles/u1/v1/p.jpg']) expect(storage.delete).toHaveBeenCalledWith(k);
  });

  it('un échec de suppression de fichier n’annule pas la suppression du compte', async () => {
    const { service, storage } = build({ trips: 0, bookings: 0 });
    storage.delete.mockRejectedValue(new Error('panne'));
    await expect(service.deleteAccount('u1', 's1')).resolves.toBeUndefined();
  });
});

describe('UsersService.setPhoto', () => {
  it('refuse une clé qui n’a pas la forme exacte des clés d’envoi', async () => {
    const { service, storage } = build({ trips: 0, bookings: 0 });
    for (const k of [`users/u2/${FILE}.jpg`, `users/u1/../u2/${FILE}.jpg`, 'users/u1/photo.jpg', `users/u1/${FILE}.html`]) {
      await expect(service.setPhoto('u1', k)).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(storage.headValidated).toBeUndefined();
  });
});
