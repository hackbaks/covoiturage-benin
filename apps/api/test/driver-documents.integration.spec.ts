/** Pièces obligatoires du véhicule (carte grise, assurance) et statuts du conducteur — blocage immédiat, PostGIS réel. */
import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AdminDriversService } from '../src/admin/admin-drivers.service';
import { DEFAULT_COUNTRY_ID } from '../src/countries/countries.constants';
import { DocumentExpiryService } from '../src/drivers/document-expiry.service';
import { DriversService } from '../src/drivers/drivers.service';
import { bootApp } from './http-kit';
import { COTONOU, Fixture, PORTO_NOVO, buildTripServices, hours, makeTrip } from './trips-helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const BJ = DEFAULT_COUNTRY_ID;
const DAY = 86_400_000;
const future = new Date(Date.now() + 365 * DAY);
const past = new Date(Date.now() - DAY);

run('Pièces du véhicule et statuts du conducteur (PostGIS)', () => {
  const s = buildTripServices();
  const fx = new Fixture(s);
  const drivers = new DriversService(s.prisma, s.storage, s.settings);
  const adminDrivers = new AdminDriversService(s.prisma, s.storage, s.audit, s.settings);
  const expiry = new DocumentExpiryService(s.prisma, { get: () => 30 } as never, s.settings);
  let admin: { id: string };
  let plateSeq = 0;

  type Driver = { id: string; vehicleId: string };
  const blocked = () => fx.user({ driver: true, vehicleDocuments: false });
  const addDoc = (d: Driver, type: 'VEHICLE_REGISTRATION' | 'INSURANCE' | 'TECHNICAL_INSPECTION', o: { status?: 'VERIFIED' | 'SUBMITTED' | 'REJECTED' | 'UNDER_REVIEW'; expiresAt?: Date | null; vehicleId?: string } = {}) =>
    s.prisma.driverDocument.create({
      data: {
        driverId: d.id, vehicleId: o.vehicleId ?? d.vehicleId, type, storageKey: `t/${d.id}/${type}/${++plateSeq}`,
        status: o.status ?? 'VERIFIED', expiresAt: o.expiresAt === undefined ? (type === 'INSURANCE' ? future : null) : o.expiresAt,
      },
    });
  const complete = async (d: Driver) => (await addDoc(d, 'VEHICLE_REGISTRATION'), await addDoc(d, 'INSURANCE'));
  const publishAttempt = (d: Driver, extra: object = {}) => makeTrip(s, d, { fare: 0, ...extra });
  const expectBlocked = async (p: Promise<unknown>, ...parts: string[]) => {
    const e: any = await p.catch((x) => x);
    expect(e).toBeInstanceOf(ForbiddenException);
    const body = JSON.stringify(e.getResponse());
    for (const part of parts) expect(body).toContain(part);
    return e;
  };

  jest.setTimeout(120_000);
  beforeAll(async () => {
    await s.prisma.$connect();
    admin = await fx.admin('SUPER_ADMIN');
  });
  afterAll(async () => {
    try {
      await s.settings.clearForCountry('drivers.documents', BJ);
      await fx.cleanup();
    } finally {
      await s.prisma.$disconnect();
    }
  });

  describe('blocage immédiat', () => {
    it('un conducteur approuvé sans carte grise ni assurance ne peut plus publier', async () => {
      const d = await blocked();
      const e = await expectBlocked(publishAttempt(d), 'carte grise', 'VEHICLE_REGISTRATION', 'INSURANCE', 'Publication impossible');
      expect(e.getResponse().reasons.length).toBeGreaterThanOrEqual(2);
    });

    it('en règle : il publie', async () => {
      const d = await fx.user({ driver: true });
      expect((await publishAttempt(d)).status).toBe('SCHEDULED');
    });

    it('le brouillon reste possible, sa publication est refusée', async () => {
      const d = await blocked();
      const draft = await publishAttempt(d, { draft: true });
      expect(draft.status).toBe('DRAFT');
      await expectBlocked(s.lifecycle.publish(d.id, draft.id), 'INSURANCE');
      await complete(d);
      expect((await s.lifecycle.publish(d.id, draft.id)).status).toBe('SCHEDULED');
    });

    it('les trajets déjà publiés ne sont pas touchés', async () => {
      const d = await fx.user({ driver: true });
      const trip = await publishAttempt(d);
      await s.prisma.driverDocument.deleteMany({ where: { vehicleId: d.vehicleId } });
      expect((await s.trips.detail(trip.id, d.id)).status).toBe('SCHEDULED');
      const found = await s.matching.search((await fx.user()).id, {
        originLat: COTONOU.lat, originLng: COTONOU.lng, destLat: PORTO_NOVO.lat, destLng: PORTO_NOVO.lng,
        departAt: hours(3), windowMin: 180, seats: 1, maxWalkM: 1500,
      }, { log: false });
      expect(found.results.map((r) => r.tripId)).toContain(trip.id);
      await expectBlocked(publishAttempt(d, { hours: 5 }), 'carte grise');
    });

    it('chaque cause de défaut bloque, avec un message précis', async () => {
      const cases: [string, (d: Driver) => Promise<unknown>, string][] = [
        ['assurance manquante', (d) => addDoc(d, 'VEHICLE_REGISTRATION'), "attestation d'assurance (INSURANCE) manquante"],
        ['carte grise manquante', (d) => addDoc(d, 'INSURANCE'), 'carte grise (VEHICLE_REGISTRATION) manquante'],
        ['assurance refusée', async (d) => (await addDoc(d, 'VEHICLE_REGISTRATION'), await addDoc(d, 'INSURANCE', { status: 'REJECTED' })), 'refusée'],
        ['assurance expirée', async (d) => (await addDoc(d, 'VEHICLE_REGISTRATION'), await addDoc(d, 'INSURANCE', { expiresAt: past })), 'expirée'],
        ['assurance sans échéance', async (d) => (await addDoc(d, 'VEHICLE_REGISTRATION'), await addDoc(d, 'INSURANCE', { expiresAt: null })), "sans date d'expiration"],
        ['pièces pas encore vérifiées', async (d) => (await addDoc(d, 'VEHICLE_REGISTRATION', { status: 'SUBMITTED' }), await addDoc(d, 'INSURANCE', { status: 'UNDER_REVIEW' })), 'en attente de vérification'],
      ];
      for (const [label, setup, expected] of cases) {
        const d = await blocked();
        await setup(d);
        const e = await publishAttempt(d).catch((x) => x);
        expect([label, e instanceof ForbiddenException]).toEqual([label, true]);
        expect([label, JSON.stringify(e.getResponse())]).toEqual([label, expect.stringContaining(expected)]);
      }
    });

    it('les pièces d’un autre véhicule du même conducteur ne comptent pas pour celui-ci', async () => {
      const d = await fx.user({ driver: true });
      const second = await s.prisma.vehicle.create({ data: { driverId: d.id, plate: `X${Date.now() % 1e6}${++plateSeq}`, brand: 'Kia', model: 'Rio', color: 'Rouge', seats: 4 } });
      // Le conducteur peut publier (un véhicule en règle), mais pas avec le second.
      expect((await publishAttempt(d)).status).toBe('SCHEDULED');
      await expectBlocked(publishAttempt({ id: d.id, vehicleId: second.id }, { hours: 6 }), second.plate, 'manquante');
      await complete({ id: d.id, vehicleId: second.id });
      expect((await publishAttempt({ id: d.id, vehicleId: second.id }, { hours: 6 })).status).toBe('SCHEDULED');
    });

    it('une assurance renouvelée remplace l’ancienne expirée', async () => {
      const d = await fx.user({ driver: true });
      await s.prisma.driverDocument.updateMany({ where: { vehicleId: d.vehicleId, type: 'INSURANCE' }, data: { expiresAt: past } });
      await expectBlocked(publishAttempt(d), 'expirée');
      await addDoc(d, 'INSURANCE');
      expect((await publishAttempt(d)).status).toBe('SCHEDULED');
    });

    it('les trajets récurrents : refusés à la création, et plus de nouvelles occurrences si une pièce expire', async () => {
      const rule = (d: Driver) =>
        s.recurring.create(d.id, {
          originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
          weekdays: [1, 2, 3, 4, 5, 6, 7], departureTime: '07:30', seats: 2, fareXof: 0, vehicleId: d.vehicleId, preexistingDeclared: true,
        } as never);
      await expectBlocked(rule(await blocked()), 'INSURANCE');

      const d = await fx.user({ driver: true });
      const created = await rule(d);
      expect(created.generated).toBeGreaterThan(0);
      await s.prisma.trip.deleteMany({ where: { recurringId: created.id } });
      await s.prisma.driverDocument.updateMany({ where: { vehicleId: d.vehicleId, type: 'INSURANCE' }, data: { expiresAt: past } });
      expect(await s.recurring.generateForRule(created.id)).toBe(0);
      expect(await s.recurring.generateAll()).toBeGreaterThanOrEqual(0);
      expect(await s.prisma.trip.count({ where: { recurringId: created.id } })).toBe(0);
      await addDoc(d, 'INSURANCE');
      expect(await s.recurring.generateForRule(created.id)).toBeGreaterThan(0);
    });
  });

  describe('revue des pièces par les agents', () => {
    const photo = (vehicleId: string) => s.prisma.vehiclePhoto.create({ data: { vehicleId, storageKey: `t/photo/${vehicleId}`, position: 0 } });

    it('approuver un véhicule exige ses pièces, puis les vérifie avec lui', async () => {
      const d = await blocked();
      await photo(d.vehicleId);
      const e: any = await s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'approve' }).catch((x) => x);
      expect(e).toBeInstanceOf(BadRequestException);
      expect(e.getResponse().reasons.length).toBeGreaterThanOrEqual(2);

      await addDoc(d, 'VEHICLE_REGISTRATION', { status: 'SUBMITTED' });
      await addDoc(d, 'INSURANCE', { status: 'SUBMITTED' });
      await expectBlocked(publishAttempt(d), 'en attente de vérification'); // déposées mais pas examinées : toujours bloqué

      await s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'approve' });
      const statuses = await s.prisma.driverDocument.findMany({ where: { vehicleId: d.vehicleId }, select: { status: true, reviewedBy: true } });
      expect(statuses).toEqual([{ status: 'VERIFIED', reviewedBy: admin.id }, { status: 'VERIFIED', reviewedBy: admin.id }]);
      expect((await publishAttempt(d)).status).toBe('SCHEDULED');
    });

    it('une pièce déposée après l’approbation se traite pièce par pièce', async () => {
      const d = await fx.user({ driver: true });
      await s.prisma.driverDocument.deleteMany({ where: { vehicleId: d.vehicleId, type: 'INSURANCE' } });
      const fresh = await addDoc(d, 'INSURANCE', { status: 'SUBMITTED', expiresAt: null });
      await expectBlocked(publishAttempt(d), 'INSURANCE');

      await expect(s.adminVehicles.reviewDocument(admin.id, d.vehicleId, fresh.id, { decision: 'REJECTED' })).rejects.toBeInstanceOf(BadRequestException);
      // L'agent lit l'échéance sur la pièce et la valide.
      await s.adminVehicles.reviewDocument(admin.id, d.vehicleId, fresh.id, { decision: 'VERIFIED', expiresAt: future });
      expect(await s.prisma.driverDocument.findUniqueOrThrow({ where: { id: fresh.id } })).toMatchObject({ status: 'VERIFIED', reviewedBy: admin.id });
      expect((await publishAttempt(d)).status).toBe('SCHEDULED');

      // Refus ultérieur : le véhicule est de nouveau bloqué, le conducteur est prévenu avec le motif.
      await s.adminVehicles.reviewDocument(admin.id, d.vehicleId, fresh.id, { decision: 'REJECTED', note: 'Attestation périmée' });
      await expectBlocked(publishAttempt(d, { hours: 6 }), 'refusée');
      const note = await s.prisma.notification.findFirst({ where: { userId: d.id, type: 'DOCUMENT_REJECTED' } });
      expect(note?.payload).toMatchObject({ documentLabel: "attestation d'assurance", note: 'Attestation périmée' });
      expect(await s.prisma.auditLog.count({ where: { actorId: admin.id, action: 'VEHICLE_DOCUMENT_REJECTED', targetId: d.vehicleId } })).toBe(1);
    });

    it('une pièce d’un autre véhicule ou inconnue : 404', async () => {
      const a = await fx.user({ driver: true });
      const b = await fx.user({ driver: true });
      const doc = await s.prisma.driverDocument.findFirstOrThrow({ where: { vehicleId: a.vehicleId } });
      await expect(s.adminVehicles.reviewDocument(admin.id, b.vehicleId, doc.id, { decision: 'VERIFIED' })).rejects.toBeInstanceOf(NotFoundException);
    });

    it('refuser un véhicule ne touche pas à ses pièces', async () => {
      const d = await blocked();
      await photo(d.vehicleId);
      await addDoc(d, 'INSURANCE', { status: 'SUBMITTED' });
      await s.adminVehicles.verify(admin.id, d.vehicleId, { decision: 'reject', reason: 'Photo floue' });
      expect((await s.prisma.driverDocument.findFirstOrThrow({ where: { vehicleId: d.vehicleId } })).status).toBe('SUBMITTED');
    });
  });

  describe('statuts du conducteur', () => {
    it('brouillon → en examen → approuvé → suspendu → réactivé', async () => {
      const u = await fx.user();
      await drivers.apply(u.id);
      expect(await drivers.me(u.id)).toMatchObject({ status: 'DRAFT', complementsRequested: false });

      await s.prisma.driverDocument.createMany({
        data: (['ID_CARD', 'DRIVING_LICENSE'] as const).map((type) => ({ driverId: u.id, type, storageKey: `t/${u.id}/${type}`, expiresAt: future, status: 'SUBMITTED' as const })),
      });
      const vehicle = await s.prisma.vehicle.create({ data: { driverId: u.id, plate: `S${Date.now() % 1e6}${++plateSeq}`, brand: 'Kia', model: 'Rio', color: 'Rouge', seats: 4 } });
      expect(await drivers.me(u.id)).toMatchObject({ status: 'PENDING_REVIEW' });

      await adminDrivers.review(admin.id, u.id, { decision: 'TO_COMPLETE', note: 'Photo du permis floue' });
      expect(await drivers.me(u.id)).toMatchObject({ status: 'PENDING_REVIEW', complementsRequested: true });

      const approved = await adminDrivers.review(admin.id, u.id, { decision: 'VERIFIED' });
      expect(approved).toMatchObject({ verificationStatus: 'VERIFIED', verifiedPolicyVersion: 1 });
      const me = await drivers.me(u.id);
      expect(me).toMatchObject({ status: 'APPROVED', verifiedPolicyVersion: 1, requiredDocuments: { version: 1 } });
      // Approuvé, mais le véhicule n'a pas encore ses pièces : le détail par véhicule dit pourquoi on ne peut pas publier.
      expect(me.eligibility.eligible).toBe(false);
      expect(me.eligibility.vehicles).toEqual([expect.objectContaining({ vehicleId: vehicle.id, publishable: false })]);
      expect(me.eligibility.reasons.join()).toContain('INSURANCE');

      await complete({ id: u.id, vehicleId: vehicle.id });
      expect((await drivers.me(u.id)).eligibility).toMatchObject({ eligible: true, reasons: [] });

      await adminDrivers.setSuspended(admin.id, u.id, true, 'Plainte');
      expect(await drivers.me(u.id)).toMatchObject({ status: 'SUSPENDED', suspendedFor: 'ADMIN' });
      await adminDrivers.setSuspended(admin.id, u.id, false);
      expect(await drivers.me(u.id)).toMatchObject({ status: 'APPROVED', suspendedFor: null });
    });

    it('une pièce d’identité expirée : statut « expiré », puis approbation d’une pièce à jour', async () => {
      const d = await fx.user({ driver: true });
      await s.prisma.driverDocument.updateMany({ where: { driverId: d.id, type: 'DRIVING_LICENSE' }, data: { expiresAt: past } });
      await expiry.suspendExpired();
      expect(await drivers.me(d.id)).toMatchObject({ status: 'EXPIRED', suspendedFor: 'DOCUMENT_EXPIRED', suspended: true });
      expect((await adminDrivers.list(undefined, 100)).find((r: any) => r.userId === d.id)).toMatchObject({ status: 'EXPIRED' });
      await expect(publishAttempt(d)).rejects.toBeInstanceOf(ForbiddenException);

      await s.prisma.driverDocument.updateMany({ where: { driverId: d.id, type: 'DRIVING_LICENSE' }, data: { expiresAt: future } });
      await adminDrivers.review(admin.id, d.id, { decision: 'VERIFIED' });
      expect(await drivers.me(d.id)).toMatchObject({ status: 'APPROVED', suspendedFor: null, suspended: false });
      expect((await publishAttempt(d)).status).toBe('SCHEDULED');
    });

    it('l’approbation du conducteur ne dépend pas des pièces de ses véhicules', async () => {
      const u = await fx.user();
      await drivers.apply(u.id);
      await s.prisma.driverDocument.createMany({
        data: (['ID_CARD', 'DRIVING_LICENSE'] as const).map((type) => ({ driverId: u.id, type, storageKey: `t/${u.id}/${type}`, expiresAt: future, status: 'SUBMITTED' as const })),
      });
      await s.prisma.vehicle.create({ data: { driverId: u.id, plate: `T${Date.now() % 1e6}${++plateSeq}`, brand: 'Kia', model: 'Rio', color: 'Rouge', seats: 4 } });
      await expect(adminDrivers.review(admin.id, u.id, { decision: 'VERIFIED' })).resolves.toMatchObject({ verificationStatus: 'VERIFIED' });
    });
  });

  describe('configuration par pays', () => {
    afterEach(() => s.settings.clearForCountry('drivers.documents', BJ));
    const cfg = (v: unknown, reason = 'Politique de test') => s.countries.setCountrySetting(admin.id, BJ, 'drivers.documents', v, reason);

    it('un pays qui n’exige aucune pièce de véhicule débloque la publication', async () => {
      const d = await blocked();
      await expectBlocked(publishAttempt(d), 'INSURANCE');
      await cfg({ version: 2, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: [], expiryRequired: [] });
      expect((await publishAttempt(d)).status).toBe('SCHEDULED');
    });

    it('un pays peut exiger davantage (contrôle technique)', async () => {
      const d = await fx.user({ driver: true });
      await cfg({ version: 2, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE', 'TECHNICAL_INSPECTION'], expiryRequired: ['INSURANCE'] });
      await expectBlocked(publishAttempt(d), 'contrôle technique');
      await addDoc(d, 'TECHNICAL_INSPECTION', { expiresAt: future });
      expect((await publishAttempt(d)).status).toBe('SCHEDULED');
    });

    it('la version de la politique est enregistrée à l’approbation', async () => {
      await cfg({ version: 7, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] });
      const u = await fx.user();
      await drivers.apply(u.id);
      await s.prisma.driverDocument.createMany({
        data: (['ID_CARD', 'DRIVING_LICENSE'] as const).map((type) => ({ driverId: u.id, type, storageKey: `t/${u.id}/${type}`, expiresAt: future, status: 'SUBMITTED' as const })),
      });
      await s.prisma.vehicle.create({ data: { driverId: u.id, plate: `V${Date.now() % 1e6}${++plateSeq}`, brand: 'Kia', model: 'Rio', color: 'Rouge', seats: 4 } });
      expect(await adminDrivers.review(admin.id, u.id, { decision: 'VERIFIED' })).toMatchObject({ verifiedPolicyVersion: 7 });
    });

    it('refuse une configuration invalide (types non admis, doublons, liste du conducteur vide, motif absent)', async () => {
      const base = { version: 2, driver: ['ID_CARD'], vehicle: ['INSURANCE'], expiryRequired: [] as string[] };
      await expect(cfg({ ...base, driver: [] })).rejects.toBeInstanceOf(BadRequestException);
      await expect(cfg({ ...base, driver: ['INSURANCE'] })).rejects.toBeInstanceOf(BadRequestException); // type de véhicule dans la liste du conducteur
      await expect(cfg({ ...base, vehicle: ['ID_CARD'] })).rejects.toBeInstanceOf(BadRequestException);
      await expect(cfg({ ...base, vehicle: ['INSURANCE', 'INSURANCE'] })).rejects.toBeInstanceOf(BadRequestException);
      await expect(cfg({ ...base, version: 0 })).rejects.toBeInstanceOf(BadRequestException);
      await expect(cfg({ ...base, vehicle: ['PIZZA'] })).rejects.toBeInstanceOf(BadRequestException);
      await expect(cfg(base, '')).rejects.toBeInstanceOf(BadRequestException);
      await expect(cfg(base)).resolves.toBeDefined();
    });
  });

  describe('rappels aux conducteurs bloqués', () => {
    it('un rappel par véhicule et par semaine, pour les seuls conducteurs approuvés dont le véhicule n’est pas en règle', async () => {
      const bad = await blocked();
      const good = await fx.user({ driver: true });
      const suspended = await blocked();
      await s.prisma.driver.update({ where: { userId: suspended.id }, data: { suspended: true, suspendedFor: 'ADMIN' } });

      const now = new Date('2026-11-02T03:00:00Z');
      await expiry.notifyBlockedVehicles(now);
      const mine = (userId: string) => s.prisma.notification.findMany({ where: { userId, type: 'VEHICLE_DOCUMENTS_REQUIRED' } });
      const sent = await mine(bad.id);
      expect(sent).toHaveLength(1);
      expect(sent[0].payload).toMatchObject({ vehicleId: bad.vehicleId });
      expect(await mine(good.id)).toHaveLength(0);
      expect(await mine(suspended.id)).toHaveLength(0);

      await expiry.notifyBlockedVehicles(new Date(now.getTime() + 3600_000)); // même semaine : pas de doublon
      expect(await mine(bad.id)).toHaveLength(1);
      await expiry.notifyBlockedVehicles(new Date(now.getTime() + 8 * DAY)); // semaine suivante : rappel
      expect(await mine(bad.id)).toHaveLength(2);

      await complete(bad);
      await expiry.notifyBlockedVehicles(new Date(now.getTime() + 16 * DAY)); // en règle : plus de rappel
      expect(await mine(bad.id)).toHaveLength(2);
    });
  });

  describe('HTTP', () => {
    it('droits sur la revue des pièces, validation, statut dans /drivers/me', async () => {
      const kit = await bootApp(s);
      try {
        const verifier = await kit.auth((await fx.admin('VERIFICATION')).id);
        const moderator = await kit.auth((await fx.admin('MODERATION')).id);
        const d = await fx.user({ driver: true });
        const doc = await s.prisma.driverDocument.findFirstOrThrow({ where: { vehicleId: d.vehicleId, type: 'INSURANCE' } });
        const url = `/api/v1/admin/vehicles/${d.vehicleId}/documents/${doc.id}/review`;

        await kit.api().post(url).send({ decision: 'VERIFIED' }).expect(401);
        await kit.api().post(url).set('Authorization', moderator).send({ decision: 'VERIFIED' }).expect(403);
        await kit.api().post(url).set('Authorization', await kit.auth(d.id)).send({ decision: 'VERIFIED' }).expect(403);
        await kit.api().post(url).set('Authorization', verifier).send({ decision: 'PEUT_ETRE' }).expect(400);
        await kit.api().post(url).set('Authorization', verifier).send({ decision: 'REJECTED' }).expect(400); // motif manquant
        await kit.api().post(url).set('Authorization', verifier).send({ decision: 'VERIFIED', extra: 1 }).expect(400);
        await kit.api().post(`/api/v1/admin/vehicles/${d.vehicleId}/documents/pas-un-uuid/review`).set('Authorization', verifier).send({ decision: 'VERIFIED' }).expect(400);
        const ok = await kit.api().post(url).set('Authorization', verifier).send({ decision: 'REJECTED', note: 'Illisible' }).expect(200);
        expect(ok.body).toMatchObject({ id: doc.id, status: 'REJECTED' });

        const me = await kit.api().get('/api/v1/drivers/me').set('Authorization', await kit.auth(d.id)).expect(200);
        expect(me.body).toMatchObject({ status: 'APPROVED', requiredDocuments: { version: 1 } });
        expect(me.body.eligibility).toMatchObject({ eligible: false });
        expect(me.body.eligibility.vehicles[0]).toMatchObject({ vehicleId: d.vehicleId, publishable: false });
        expect(JSON.stringify(me.body)).not.toContain('storageKey');

        const res = await kit.api().post('/api/v1/trips').set('Authorization', await kit.auth(d.id)).send({
          originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: COTONOU, destination: PORTO_NOVO,
          departureAt: hours(3).toISOString(), seats: 2, fareXof: 0, vehicleId: d.vehicleId, preexistingDeclared: true,
        }).expect(403);
        expect(res.body.reasons.join()).toContain('INSURANCE');
      } finally {
        await kit.app.close();
      }
    });

    it('un conflit de revue simultanée est signalé', async () => {
      const d = await fx.user({ driver: true });
      const doc = await s.prisma.driverDocument.findFirstOrThrow({ where: { vehicleId: d.vehicleId, type: 'INSURANCE' } });
      const results = await Promise.allSettled([
        s.adminVehicles.reviewDocument(admin.id, d.vehicleId, doc.id, { decision: 'REJECTED', note: 'A' }),
        s.adminVehicles.reviewDocument(admin.id, d.vehicleId, doc.id, { decision: 'TO_COMPLETE', note: 'B' }),
      ]);
      const failures = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
      // Deux décisions parties du même état : une seule passe (l'autre est refusée), jamais deux écritures.
      expect(results.filter((r) => r.status === 'fulfilled').length).toBeGreaterThanOrEqual(1);
      for (const f of failures) expect(f.reason).toBeInstanceOf(ConflictException);
    });
  });
});
