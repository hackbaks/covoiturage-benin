/** Vérification des véhicules sur la vraie base : plaque immuable, désactivation, paramètre de vérification, annonces, audit. */
import { BadRequestException, ConflictException } from '@nestjs/common';
import { COTONOU, Fixture, PORTO_NOVO, buildServices } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Véhicules (PostgreSQL)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  let seq = 0;

  beforeAll(() => s.prisma.$connect());
  afterAll(async () => {
    await s.prisma.setting.deleteMany({ where: { key: 'vehicles.requireVerified' } });
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  /** Ajoute une photo « envoyée » au stockage simulé puis confirmée. */
  async function photo(driverId: string, vehicleId: string) {
    const key = `vehicles/${driverId}/${vehicleId}/${++seq}.jpg`;
    s.files.add(key);
    return s.vehicles.addPhotos(driverId, vehicleId, [key]);
  }

  const auditActions = async (vehicleId: string) =>
    (await s.prisma.auditLog.findMany({ where: { targetType: 'Vehicle', targetId: vehicleId }, select: { action: true } })).map((l) => l.action);

  it('crée un véhicule en attente avec une plaque normalisée et une trace d’audit', async () => {
    const d = await fx.user({ driver: true });
    const v = await s.vehicles.create(d.id, { plate: `qa-${Date.now() % 100000}-zz`, brand: 'Kia', model: 'Rio', color: 'Gris', seats: 3 });
    expect(v.verification).toBe('PENDING');
    expect(v.plate).toMatch(/^QA \d+ ZZ$/);
    expect(await auditActions(v.id)).toContain('VEHICLE_CREATED');
    await expect(s.vehicles.create(d.id, { plate: v.plate.toLowerCase(), brand: 'Kia', model: 'Rio', color: 'Gris', seats: 3 })).rejects.toBeInstanceOf(ConflictException);
  });

  it('la plaque est immuable une fois le véhicule vérifié ; une autre modification le remet en attente', async () => {
    const admin = await fx.admin('VERIFICATION');
    const d = await fx.user({ driver: true });
    await photo(d.id, d.vehicleId);
    await s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'approve' });
    expect((await s.prisma.vehicle.findUniqueOrThrow({ where: { id: d.vehicleId } })).verification).toBe('VERIFIED');

    await expect(s.vehicles.update(d.id, d.vehicleId, { plate: 'NEW 0001' })).rejects.toBeInstanceOf(ConflictException);
    expect((await s.prisma.vehicle.findUniqueOrThrow({ where: { id: d.vehicleId } })).plate).not.toBe('NEW 0001');

    // Désactiver ou changer les places ne retire pas le badge.
    await s.vehicles.update(d.id, d.vehicleId, { seats: 3 });
    expect((await s.prisma.vehicle.findUniqueOrThrow({ where: { id: d.vehicleId } })).verification).toBe('VERIFIED');

    const updated = await s.vehicles.update(d.id, d.vehicleId, { color: 'Rouge' });
    expect(updated).toMatchObject({ color: 'Rouge', verification: 'PENDING', verifiedAt: null, verifiedBy: null });
    expect(await auditActions(d.vehicleId)).toEqual(expect.arrayContaining(['VEHICLE_VERIFIED', 'VEHICLE_UPDATED']));
  });

  it('approbation et refus concurrents : un seul gagne', async () => {
    const admin = await fx.admin('VERIFICATION');
    for (let i = 0; i < 3; i++) {
      const d = await fx.user({ driver: true });
      await photo(d.id, d.vehicleId);
      const results = await Promise.allSettled([
        s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'approve' }),
        s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'reject', reason: 'Photo non conforme' }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const notified = await s.prisma.notification.count({ where: { userId: d.id, type: { in: ['VEHICLE_VERIFIED', 'VEHICLE_REJECTED'] } } });
      expect(notified).toBe(1);
    }
  });

  it('refuse l’approbation sans photo et le refus sans motif', async () => {
    const admin = await fx.admin('VERIFICATION');
    const d = await fx.user({ driver: true });
    await expect(s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'approve' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'reject' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('un véhicule désactivé ne peut pas servir à publier un trajet', async () => {
    const d = await fx.user({ driver: true });
    const second = await s.vehicles.create(d.id, { plate: `ZB${Date.now() % 1000000}`, brand: 'Kia', model: 'Rio', color: 'Gris', seats: 3 });
    await s.vehicles.update(d.id, second.id, { active: false });
    expect(await auditActions(second.id)).toContain('VEHICLE_DEACTIVATED');

    await expect(fx.trip({ id: d.id, vehicleId: second.id })).rejects.toThrow('pas actif');
    await expect(fx.trip(d)).resolves.toBeDefined(); // l'autre véhicule reste utilisable

    await s.vehicles.update(d.id, second.id, { active: true });
    await expect(fx.trip({ id: d.id, vehicleId: second.id }, 2, 6)).resolves.toBeDefined();
    expect(await auditActions(second.id)).toContain('VEHICLE_REACTIVATED');
  });

  it('un conducteur dont tous les véhicules sont désactivés ne peut plus publier', async () => {
    const d = await fx.user({ driver: true });
    await s.vehicles.update(d.id, d.vehicleId, { active: false });
    await expect(fx.trip(d)).rejects.toThrow();
  });

  it('avec vehicles.requireVerified, seul un véhicule vérifié peut publier', async () => {
    const admin = await fx.admin('VERIFICATION');
    const d = await fx.user({ driver: true });
    await photo(d.id, d.vehicleId);
    await s.settings.set('vehicles.requireVerified', true);
    try {
      await expect(fx.trip(d)).rejects.toThrow('vérifié');
      await s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'approve' });
      await expect(fx.trip(d)).resolves.toBeDefined();
    } finally {
      await s.settings.set('vehicles.requireVerified', false);
    }
    // Paramètre désactivé (valeur par défaut) : un véhicule en attente suffit.
    const other = await fx.user({ driver: true });
    await expect(fx.trip(other)).resolves.toBeDefined();
  });

  it('l’annonce et la recherche exposent le badge et les photos, jamais la plaque aux non-acceptés', async () => {
    const admin = await fx.admin('VERIFICATION');
    const d = await fx.user({ driver: true });
    const pax = await fx.user();
    await photo(d.id, d.vehicleId);
    await s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'approve' });
    const trip = await fx.trip(d, 3, 5);

    const asPax = await s.trips.detail(trip.id, pax.id);
    expect(asPax.vehicle).toMatchObject({ verified: true });
    expect((asPax.vehicle as any).plate).toBeUndefined();
    expect(asPax.vehicle.photos).toHaveLength(1);
    expect(asPax.vehicle.photos[0]).toContain('signed:');
    expect((await s.trips.detail(trip.id, d.id)).vehicle).toHaveProperty('plate');

    const found = (
      await s.matching.search(pax.id, {
        originLat: 6.3703, originLng: 2.3912, destLat: 6.4969, destLng: 2.6289,
        departAt: new Date(Date.now() + 5 * 3_600_000), windowMin: 120, seats: 1, maxWalkM: 3000,
      })
    ).results.find((r) => r.tripId === trip.id);
    expect(found?.vehicle).toMatchObject({ verified: true });
    expect((found?.vehicle as any).plate).toBeUndefined();
    expect(found?.vehicle?.photos).toHaveLength(1);

    // Après une modification d'identité du véhicule, le badge disparaît de l'annonce.
    await s.vehicles.update(d.id, d.vehicleId, { model: 'Corolla' });
    expect((await s.trips.detail(trip.id, pax.id)).vehicle.verified).toBe(false);
  });

  it('GET véhicule : plaque visible du propriétaire, des administrateurs et des passagers acceptés seulement', async () => {
    const admin = await fx.admin('VERIFICATION');
    const d = await fx.user({ driver: true });
    const accepted = await fx.user();
    const pending = await fx.user();
    const stranger = await fx.user();
    const trip = await fx.trip(d, 3, 6);
    // Réservations créées directement : seul le statut compte ici (le parcours de paiement est testé ailleurs).
    await s.prisma.booking.create({ data: { tripId: trip.id, passengerId: accepted.id, status: 'ACCEPTED' } });
    await s.prisma.booking.create({ data: { tripId: trip.id, passengerId: pending.id, status: 'PENDING' } });

    expect(((await s.vehicles.get(d.id, d.vehicleId)) as any).plate).toBeDefined();
    expect(((await s.vehicles.get(admin.id, d.vehicleId)) as any).plate).toBeDefined();
    expect(((await s.vehicles.get(accepted.id, d.vehicleId)) as any).plate).toBeDefined();
    expect(((await s.vehicles.get(pending.id, d.vehicleId)) as any).plate).toBeUndefined();
    expect(((await s.vehicles.get(stranger.id, d.vehicleId)) as any).plate).toBeUndefined();
    await expect(s.vehicles.verification(stranger.id, d.vehicleId)).rejects.toThrow();
    expect(await s.vehicles.verification(d.id, d.vehicleId)).toMatchObject({ verification: 'PENDING' });
  });

  it('limite à 5 photos, y compris en concurrence, et supprime une photo du stockage', async () => {
    const d = await fx.user({ driver: true });
    const keys = (n: number) =>
      Array.from({ length: n }, () => {
        const key = `vehicles/${d.id}/${d.vehicleId}/c${++seq}.jpg`;
        s.files.add(key);
        return key;
      });
    const results = await Promise.allSettled([
      s.vehicles.addPhotos(d.id, d.vehicleId, keys(3)),
      s.vehicles.addPhotos(d.id, d.vehicleId, keys(3)),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await s.prisma.vehiclePhoto.count({ where: { vehicleId: d.vehicleId } })).toBe(3);
    await s.vehicles.addPhotos(d.id, d.vehicleId, keys(2));
    await expect(s.vehicles.addPhotos(d.id, d.vehicleId, keys(1))).rejects.toBeInstanceOf(BadRequestException);

    const first = await s.prisma.vehiclePhoto.findFirstOrThrow({ where: { vehicleId: d.vehicleId } });
    await s.vehicles.removePhoto(d.id, d.vehicleId, first.id);
    expect(s.removed).toContain(first.storageKey);
    expect(await s.prisma.vehiclePhoto.count({ where: { vehicleId: d.vehicleId } })).toBe(4);
  });

  it('un autre conducteur ne peut ni modifier ni ajouter de photo au véhicule', async () => {
    const d = await fx.user({ driver: true });
    const other = await fx.user({ driver: true });
    await expect(s.vehicles.update(other.id, d.vehicleId, { color: 'Rouge' })).rejects.toThrow();
    const key = `vehicles/${other.id}/${d.vehicleId}/x.jpg`;
    s.files.add(key);
    await expect(s.vehicles.addPhotos(other.id, d.vehicleId, [key])).rejects.toThrow();
  });

  it('la file d’attente liste les véhicules à vérifier avec des photos signées', async () => {
    const d = await fx.user({ driver: true });
    await photo(d.id, d.vehicleId);
    const list = await s.adminVehicles.pending(100, 0);
    const mine = list.find((v) => v.id === d.vehicleId);
    expect(mine?.photos[0].url).toContain('signed:');
    expect(mine?.owner).toBeDefined();
  });
  const rule = (vehicleId: string) => ({
    originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
    weekdays: [1, 2, 3, 4, 5, 6, 7], departureTime: '07:30', seats: 2, vehicleId, preexistingDeclared: true,
  });

  it('un trajet récurrent refuse un véhicule désactivé', async () => {
    const d = await fx.user({ driver: true });
    await s.vehicles.update(d.id, d.vehicleId, { active: false });
    await expect(s.recurring.create(d.id, rule(d.vehicleId))).rejects.toBeInstanceOf(BadRequestException);
    expect(await s.prisma.recurringTrip.count({ where: { driverId: d.id } })).toBe(0);
  });

  it('la génération quotidienne ignore une règle dont le véhicule a été désactivé', async () => {
    const d = await fx.user({ driver: true });
    const created = await s.recurring.create(d.id, rule(d.vehicleId));
    expect(created.generated).toBeGreaterThan(0);
    await s.vehicles.update(d.id, d.vehicleId, { active: false });
    await s.prisma.trip.deleteMany({ where: { recurringId: created.id } });
    await s.recurring.generateAll();
    expect(await s.prisma.trip.count({ where: { recurringId: created.id } })).toBe(0);
  });

  it('les justificatifs (carte grise, assurance, contrôle technique) sont optionnels et visibles du propriétaire et de l’administrateur seulement', async () => {
    const admin = await fx.admin('VERIFICATION');
    const d = await fx.user({ driver: true });
    const pax = await fx.user({});
    await photo(d.id, d.vehicleId);
    // Sans justificatif, la vérification reste possible.
    expect((await s.vehicles.verification(d.id, d.vehicleId)).documents).toEqual([]);
    for (const type of ['VEHICLE_REGISTRATION', 'INSURANCE', 'TECHNICAL_INSPECTION'] as const) {
      await s.prisma.driverDocument.create({ data: { driverId: d.id, vehicleId: d.vehicleId, type, storageKey: `docs/${d.id}/${type}` } });
    }
    const own = await s.vehicles.verification(d.id, d.vehicleId);
    expect(own.documents.map((x) => x.type).sort()).toEqual(['INSURANCE', 'TECHNICAL_INSPECTION', 'VEHICLE_REGISTRATION']);
    expect(JSON.stringify(own)).not.toContain('storageKey');

    const detail = await s.adminVehicles.detail(admin.id, d.vehicleId);
    expect(detail.documents).toHaveLength(3);
    expect(detail.documents.every((x) => x.url.includes('signed:'))).toBe(true);
    expect(await auditActions(d.vehicleId)).toContain('VEHICLE_DOCUMENTS_VIEWED');

    await expect(s.vehicles.verification(pax.id, d.vehicleId)).rejects.toThrow();
    expect(JSON.stringify(await s.vehicles.get(pax.id, d.vehicleId))).not.toContain('docs/');
    await expect(s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'approve' })).resolves.toMatchObject({ verification: 'VERIFIED' });
  });
});
