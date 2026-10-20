import { DEFAULT_DOCUMENT_REQUIREMENTS as REQ } from './document-requirements';
import { DocumentExpiryService } from './document-expiry.service';

function build(expired: { driverId: string }[]) {
  const prisma: any = {
    driverDocument: { findMany: jest.fn().mockResolvedValue(expired) },
    driver: { updateMany: jest.fn().mockReturnValue('driver-op') },
    auditLog: { createMany: jest.fn().mockReturnValue('audit-op') },
    notification: { createMany: jest.fn().mockReturnValue('notif-op') },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const config: any = { get: () => 30 };
  return { service: new DocumentExpiryService(prisma, config), prisma };
}

describe('DocumentExpiryService.suspendExpired', () => {
  it('ne fait rien sans pièce expirée', async () => {
    const { service, prisma } = build([]);
    expect(await service.suspendExpired()).toBe(0);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('suspend les conducteurs concernés, journalise et notifie dans une seule transaction', async () => {
    const { service, prisma } = build([{ driverId: 'u1' }, { driverId: 'u2' }]);
    expect(await service.suspendExpired(new Date('2026-10-12T03:00:00Z'))).toBe(2);
    expect(prisma.driver.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: { in: ['u1', 'u2'] } } }),
    );
    expect(prisma.$transaction).toHaveBeenCalledWith(['driver-op', 'audit-op', 'notif-op']);
  });
});

describe('DocumentExpiryService.warnExpiringSoon', () => {
  it('crée des notifications dédupliquées par pièce', async () => {
    const { service, prisma } = build([]);
    prisma.driverDocument.findMany.mockResolvedValue([
      { id: 'd1', type: 'ID_CARD', expiresAt: new Date('2026-10-20'), driverId: 'u1' },
    ]);
    prisma.notification.createMany.mockResolvedValue({ count: 1 });
    expect(await service.warnExpiringSoon(new Date('2026-10-12'))).toBe(1);
    const arg = prisma.notification.createMany.mock.calls[0][0];
    expect(arg.skipDuplicates).toBe(true);
    expect(arg.data[0].dedupeKey).toBe('doc-expiring:d1');
  });
});

describe('DocumentExpiryService : cause de la suspension et rappels de pièces de véhicule', () => {
  it('une suspension pour pièce expirée enregistre sa cause (statut « expiré »)', async () => {
    const { service, prisma } = build([{ driverId: 'd1' }]);
    await service.suspendExpired();
    expect(prisma.driver.updateMany).toHaveBeenCalledWith({
      where: { userId: { in: ['d1'] } },
      data: expect.objectContaining({ suspended: true, suspendedFor: 'DOCUMENT_EXPIRED' }),
    });
  });

  function reminders(driver: object, settings = { documentRequirements: jest.fn().mockResolvedValue(REQ) }) {
    const created: any[] = [];
    const prisma: any = {
      driver: { findMany: jest.fn().mockResolvedValueOnce([driver]).mockResolvedValue([]) },
      notification: { createMany: jest.fn(async ({ data }: any) => (created.push(...data), { count: data.length })) },
    };
    return { service: new DocumentExpiryService(prisma, { get: () => 30 } as any, settings as any), created, settings, prisma };
  }
  const future = new Date(Date.now() + 365 * 86_400_000);
  const driver = (documents: any[]) => ({
    userId: 'u1', user: { countryId: 'bj' }, vehicles: [{ id: 'v1', plate: 'AB 1' }], documents,
  });

  it('prévient d’un véhicule sans pièces, une fois par semaine et par véhicule', async () => {
    const { service, created } = reminders(driver([]));
    expect(await service.notifyBlockedVehicles(new Date('2026-10-12T03:00:00Z'))).toBe(1);
    expect(created[0]).toMatchObject({ userId: 'u1', type: 'VEHICLE_DOCUMENTS_REQUIRED', payload: { vehicleId: 'v1', plate: 'AB 1' } });
    expect(created[0].payload.reasons).toHaveLength(2);
    expect(created[0].dedupeKey).toMatch(/^vehicle-docs:v1:\d+$/);
    // même semaine : même clé ; semaine suivante : nouvelle clé
    const week = (d: string) => Math.floor(new Date(d).getTime() / (7 * 86_400_000));
    expect(week('2026-10-12')).toBe(week('2026-10-13'));
    expect(week('2026-10-12')).not.toBe(week('2026-10-20'));
  });

  it('ne dit rien d’un véhicule en règle', async () => {
    const docs = [
      { type: 'VEHICLE_REGISTRATION', expiresAt: null, status: 'VERIFIED', vehicleId: 'v1' },
      { type: 'INSURANCE', expiresAt: future, status: 'VERIFIED', vehicleId: 'v1' },
    ];
    const { service, created } = reminders(driver(docs));
    expect(await service.notifyBlockedVehicles()).toBe(0);
    expect(created).toEqual([]);
  });

  it('charge la politique de chaque pays une seule fois', async () => {
    const { service, settings } = reminders({ ...driver([]), vehicles: [{ id: 'v1', plate: 'A' }, { id: 'v2', plate: 'B' }] });
    await service.notifyBlockedVehicles();
    expect(settings.documentRequirements).toHaveBeenCalledTimes(1);
  });

  it('sans service de réglages, ne fait rien (compatibilité)', async () => {
    const { service } = build([]);
    expect(await service.notifyBlockedVehicles()).toBe(0);
  });
});
