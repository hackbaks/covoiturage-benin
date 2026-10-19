import { ForbiddenException } from '@nestjs/common';
import { AdminInsightsService } from './admin-insights.service';
import { AdminUsersService } from './admin-users.service';

const PHONE = '+22997123456';

function buildUsers() {
  const prisma: any = {
    user: {
      findMany: jest.fn().mockResolvedValue([{ id: 'u', phone: PHONE }]),
      count: jest.fn().mockResolvedValue(1),
      findUnique: jest.fn().mockResolvedValue({ id: 'u2', status: 'ACTIVE', adminRole: null }),
      update: jest.fn(),
    },
    authSession: { updateMany: jest.fn() },
    adminRole: { findUnique: jest.fn().mockResolvedValue({ role: 'MODERATION' }) },
    trip: { findMany: jest.fn().mockResolvedValue([]) },
    booking: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: jest.fn(async (ops: any) => ops),
  };
  const audit: any = { record: jest.fn() };
  const trips: any = { cancel: jest.fn().mockResolvedValue(undefined) };
  const bookings: any = { cancel: jest.fn().mockResolvedValue(undefined) };
  return { service: new AdminUsersService(prisma, audit, trips, bookings), prisma, audit, trips, bookings };
}

const ctx = (role: any) => ({ adminId: 'adm', role });
const whereOf = (prisma: any) => prisma.user.findMany.mock.calls[0][0].where;

describe('AdminUsersService.list : recherche par numéro', () => {
  it('ne cherche jamais un numéro par fragment (contains)', async () => {
    const { service, prisma } = buildUsers();
    await service.list({ search: 'Kofi' }, ctx('SUPPORT'));
    expect(JSON.stringify(whereOf(prisma))).not.toMatch(/"phone"/);
  });

  it('un numéro E.164 complet se cherche par égalité exacte, réservé au support, et est journalisé', async () => {
    const { service, prisma, audit } = buildUsers();
    const res: any = await service.list({ search: PHONE }, ctx('SUPPORT'));
    expect(JSON.stringify(whereOf(prisma))).toContain(`"phone":"${PHONE}"`);
    expect(JSON.stringify(whereOf(prisma))).not.toContain('contains');
    expect(audit.record).toHaveBeenCalledWith('adm', 'USER_PHONE_SEARCHED', undefined, expect.not.objectContaining({ phone: PHONE }));
    expect(res.items[0].phone).not.toContain('97123456');
  });

  it('10 chiffres ou plus sans « + » sont interprétés comme un numéro complet', async () => {
    const { service, prisma } = buildUsers();
    await service.list({ search: '22997123456' }, ctx('SUPER_ADMIN'));
    expect(JSON.stringify(whereOf(prisma))).toContain(`"phone":"${PHONE}"`);
  });

  it('un fragment de chiffres trop court ne renvoie rien et ne devient pas une recherche partielle', async () => {
    const { service, prisma } = buildUsers();
    await service.list({ search: '9712' }, ctx('SUPPORT'));
    const where = JSON.stringify(whereOf(prisma));
    expect(where).not.toMatch(/"phone"/);
    expect(where).not.toContain('contains":"9712"');
  });

  it('refuse la recherche par numéro aux rôles autres que le support', async () => {
    const { service, prisma } = buildUsers();
    await expect(service.list({ search: PHONE }, ctx('MODERATION'))).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });
});

describe('AdminUsersService.setSuspended : annulations', () => {
  it('ne compte que les annulations réussies et journalise les échecs', async () => {
    const { service, prisma, audit, trips, bookings } = buildUsers();
    prisma.trip.findMany.mockResolvedValue([{ id: 't1' }, { id: 't2' }]);
    prisma.booking.findMany.mockResolvedValue([{ id: 'b1' }, { id: 'b2' }]);
    trips.cancel.mockRejectedValueOnce(new Error('boom'));
    bookings.cancel.mockRejectedValueOnce(new Error('boom'));
    const res: any = await service.setSuspended('adm', 'u2', true, 'abus');
    expect(res).toMatchObject({ cancelledTrips: 1, cancelledBookings: 1, failedTrips: 1, failedBookings: 1 });
    expect(audit.record).toHaveBeenCalledWith('adm', 'USER_SUSPENDED', { type: 'User', id: 'u2' }, expect.objectContaining({ failedTrips: 1, failedBookings: 1 }));
  });
});

describe('AdminInsightsService.exportCsv', () => {
  function buildInsights(recent = 0) {
    const prisma: any = {
      user: { findMany: jest.fn().mockResolvedValue([{ id: 'u', phone: PHONE, firstName: 'A', status: 'ACTIVE', createdAt: new Date() }]) },
      auditLog: { count: jest.fn().mockResolvedValue(recent) },
    };
    const audit: any = { record: jest.fn() };
    return { service: new AdminInsightsService(prisma, audit, {} as any), prisma, audit };
  }

  it('masque les numéros dans l’export des utilisateurs et journalise le nombre de lignes', async () => {
    const { service, audit } = buildInsights();
    const csv = await service.exportCsv('adm', 'users');
    expect(csv).not.toContain('97123456');
    expect(audit.record).toHaveBeenCalledWith('adm', 'EXPORT', { type: 'Export', id: 'users' }, { rows: 1 });
  });

  it('limite à un export des utilisateurs par heure et par administrateur', async () => {
    const { service, audit } = buildInsights(1);
    await expect(service.exportCsv('adm', 'users')).rejects.toMatchObject({ status: 429 });
    expect(audit.record).not.toHaveBeenCalled();
  });
});
