import { BadRequestException, ConflictException } from '@nestjs/common';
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

describe('UsersService.update : pays et mode de réservation par défaut', () => {
  function make(country: { status: string } | null) {
    const prisma: any = {
      country: { findUnique: jest.fn().mockResolvedValue(country) },
      user: { update: jest.fn().mockResolvedValue({ id: 'u1', identityStatus: 'NONE', preferences: null }) },
    };
    return { service: new UsersService(prisma, {} as any), prisma };
  }

  it('refuse (400) un pays inconnu ou fermé, sans rien écrire', async () => {
    const unknown = make(null);
    await expect(unknown.service.update('u1', { countryId: 'c1' })).rejects.toBeInstanceOf(BadRequestException);
    const closed = make({ status: 'INACTIVE' });
    await expect(closed.service.update('u1', { countryId: 'c1' })).rejects.toThrow(/pas ouvert/);
    expect(closed.prisma.user.update).not.toHaveBeenCalled();
  });

  it('accepte un pays ouvert', async () => {
    const { service, prisma } = make({ status: 'ACTIVE' });
    await service.update('u1', { countryId: 'c1', firstName: 'Awa' });
    expect(prisma.user.update.mock.calls[0][0].data).toEqual({ countryId: 'c1', firstName: 'Awa' });
  });

  it('autoAccept passe par la préférence (créée au besoin) et ne touche jamais le profil', async () => {
    const { service, prisma } = make(null);
    await service.update('u1', { autoAccept: true });
    expect(prisma.country.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.update.mock.calls[0][0].data).toEqual({ preferences: { upsert: { create: { autoAccept: true }, update: { autoAccept: true } } } });
  });

  it('la réponse porte autoAccept (faux par défaut), sans exposer la préférence entière', async () => {
    const { service, prisma } = make(null);
    expect(await service.update('u1', { firstName: 'Awa' })).toMatchObject({ autoAccept: false, identityVerified: false });
    prisma.user.update.mockResolvedValue({ id: 'u1', identityStatus: 'VERIFIED', preferences: { autoAccept: true } });
    const r: any = await service.update('u1', { autoAccept: true });
    expect(r).toMatchObject({ autoAccept: true, identityVerified: true });
    expect(r).not.toHaveProperty('preferences');
  });
});
