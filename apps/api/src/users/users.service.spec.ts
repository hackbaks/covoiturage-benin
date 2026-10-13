import { ConflictException } from '@nestjs/common';
import { UsersService } from './users.service';

function build(counts: { trips: number; bookings: number }) {
  const prisma: any = {
    trip: { count: jest.fn().mockResolvedValue(counts.trips) },
    booking: { count: jest.fn().mockResolvedValue(counts.bookings) },
    driverDocument: {
      findMany: jest.fn().mockResolvedValue([{ storageKey: 'drivers/u1/a.jpg' }]),
      deleteMany: jest.fn().mockReturnValue('docs-op'),
    },
    identityVerification: {
      findMany: jest.fn().mockResolvedValue([{ storageKey: 'identity/u1/id.jpg' }]),
      deleteMany: jest.fn().mockReturnValue('identity-op'),
    },
    vehiclePhoto: {
      findMany: jest.fn().mockResolvedValue([{ storageKey: 'vehicles/u1/v1/p.jpg' }]),
      deleteMany: jest.fn().mockReturnValue('photos-op'),
    },
    user: {
      findUnique: jest.fn().mockResolvedValue({ photoKey: 'users/u1/p.jpg' }),
      update: jest.fn().mockReturnValue('user-op'),
    },
    authSession: { updateMany: jest.fn().mockReturnValue('sess-op') },
    deviceToken: { deleteMany: jest.fn().mockReturnValue('dev-op') },
    auditLog: { create: jest.fn().mockReturnValue('audit-op') },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const storage: any = { delete: jest.fn().mockResolvedValue(undefined) };
  return { service: new UsersService(prisma, storage), prisma, storage };
}

describe('UsersService.deleteAccount', () => {
  it('refuse avec un trajet ou une réservation à venir', async () => {
    const { service, storage } = build({ trips: 1, bookings: 0 });
    await expect(service.deleteAccount('u1')).rejects.toBeInstanceOf(ConflictException);
    expect(storage.delete).not.toHaveBeenCalled();
  });

  it('supprime pièces et photo du stockage, anonymise le compte et révoque les sessions', async () => {
    const { service, prisma, storage } = build({ trips: 0, bookings: 0 });
    await service.deleteAccount('u1');
    expect(storage.delete).toHaveBeenCalledWith('drivers/u1/a.jpg');
    expect(storage.delete).toHaveBeenCalledWith('users/u1/p.jpg');
    expect(storage.delete).toHaveBeenCalledWith('identity/u1/id.jpg');
    expect(storage.delete).toHaveBeenCalledWith('vehicles/u1/v1/p.jpg');
    const data = prisma.user.update.mock.calls[0][0].data;
    expect(data.status).toBe('DELETED');
    expect(data.phone).toMatch(/^deleted-/);
    expect(data.firstName).toBeNull();
    expect(prisma.$transaction).toHaveBeenCalledWith(['sess-op', 'dev-op', 'docs-op', 'identity-op', 'photos-op', 'user-op', 'audit-op']);
  });
});
