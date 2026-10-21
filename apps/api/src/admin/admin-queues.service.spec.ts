import { AdminQueuesService, clampQueuePage } from './admin-queues.service';

describe('clampQueuePage', () => {
  it('20 par défaut, 100 au plus, 1 au moins ; skip jamais négatif', () => {
    expect(clampQueuePage({})).toEqual({ take: 20, skip: 0 });
    expect(clampQueuePage({ take: 500, skip: -3 })).toEqual({ take: 100, skip: 0 });
    expect(clampQueuePage({ take: 0, skip: 40 })).toEqual({ take: 1, skip: 40 });
  });
});

describe('AdminQueuesService.allBlockedVehicles', () => {
  const now = new Date('2026-10-20T00:00:00Z');
  const req = { version: 1, driver: ['ID_CARD'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] };
  const driver = (userId: string, vehicles: { id: string; plate: string; createdAt: Date }[], documents: object[]) => ({
    userId, user: { firstName: 'Awa', lastName: 'K', phone: '+22997000011', countryId: 'bj' }, vehicles, documents,
  });
  const ok = (vehicleId: string) => [
    { type: 'VEHICLE_REGISTRATION', status: 'VERIFIED', expiresAt: null, vehicleId, createdAt: new Date('2026-01-01') },
    { type: 'INSURANCE', status: 'VERIFIED', expiresAt: new Date('2027-01-01'), vehicleId, createdAt: new Date('2026-01-01') },
  ];

  function build(drivers: unknown[]) {
    const prisma: any = { driver: { findMany: jest.fn().mockResolvedValueOnce(drivers).mockResolvedValue([]) } };
    const settings: any = { documentRequirements: jest.fn().mockResolvedValue(req) };
    return { service: new AdminQueuesService(prisma, settings), settings };
  }

  it('ne liste que les véhicules en défaut, avec type et état, un numéro masqué et la date de début', async () => {
    const { service, settings } = build([
      driver('d1', [{ id: 'v1', plate: 'AA-1', createdAt: new Date('2026-02-01') }], ok('v1')),
      driver('d2', [{ id: 'v2', plate: 'BB-2', createdAt: new Date('2026-03-01') }], [
        { type: 'VEHICLE_REGISTRATION', status: 'VERIFIED', expiresAt: null, vehicleId: 'v2', createdAt: new Date('2026-03-02') },
        { type: 'INSURANCE', status: 'VERIFIED', expiresAt: new Date('2026-09-30'), vehicleId: 'v2', createdAt: new Date('2025-10-01') },
      ]),
    ]);
    const { vehicles, blockedDrivers } = await service.allBlockedVehicles(now);
    expect(settings.documentRequirements).toHaveBeenCalledWith('bj');
    expect(blockedDrivers).toBe(1);
    expect(vehicles).toHaveLength(1);
    expect(vehicles[0]).toMatchObject({
      driverId: 'd2', driverName: 'Awa K', vehicleId: 'v2', plate: 'BB-2',
      reasons: [{ type: 'INSURANCE', state: 'EXPIRED' }],
      since: '2026-09-30T00:00:00.000Z', // bloqué depuis l'échéance de l'assurance
    });
    expect(vehicles[0].driverPhone).not.toContain('97000011'); // jamais le numéro complet
  });

  it('un conducteur n’est « bloqué » que si TOUS ses véhicules actifs le sont ; tri du plus ancien au plus récent', async () => {
    const { service } = build([
      driver('d1', [{ id: 'v1', plate: 'AA-1', createdAt: new Date('2026-05-01') }, { id: 'v1b', plate: 'AA-2', createdAt: new Date('2026-05-01') }], ok('v1b')),
      driver('d3', [{ id: 'v3', plate: 'CC-3', createdAt: new Date('2026-01-01') }], []),
    ]);
    const { vehicles, blockedDrivers } = await service.allBlockedVehicles(now);
    expect(blockedDrivers).toBe(1); // d3 seulement : d1 a encore AA-2 en règle
    expect(vehicles.map((v) => v.plate)).toEqual(['CC-3', 'AA-1']);
    expect(vehicles[0].reasons).toEqual([{ type: 'VEHICLE_REGISTRATION', state: 'MISSING' }, { type: 'INSURANCE', state: 'MISSING' }]);
    expect(vehicles[0].since).toBe('2026-01-01T00:00:00.000Z'); // pièce manquante : depuis l'ajout du véhicule
  });

  it('pagination : items et total', async () => {
    const { service } = build([driver('d3', [{ id: 'v3', plate: 'CC-3', createdAt: new Date('2026-01-01') }], [])]);
    expect(await service.blockedVehicles({ take: 5, skip: 1 }, now)).toEqual({ items: [], total: 1 });
  });
});
