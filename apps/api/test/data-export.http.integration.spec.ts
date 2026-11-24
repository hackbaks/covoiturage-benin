/** Droit d'accès : l'export contient les données de la personne, et rien qui appartienne à quelqu'un d'autre ni aucun secret. */
import { INestApplication } from '@nestjs/common';
import { Fixture, buildServices } from './helpers';
import { bootApp } from './http-kit';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

run('Export des données personnelles', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  let app: INestApplication;
  let api: () => import('supertest').Agent;
  let auth: (id: string) => Promise<string>;

  beforeAll(async () => {
    const kit = await bootApp(s);
    app = kit.app;
    api = kit.api as never;
    auth = kit.auth;
  });
  afterAll(async () => {
    await fx.cleanup();
    await app.close();
  });

  it('renvoie les données de la personne, sans celles des autres ni les secrets, et journalise l’export', async () => {
    const driver = await fx.user({ driver: true });
    const passenger = await fx.user({ token: true });
    const trip = await fx.trip(driver);
    const booking = await s.bookings.create(passenger.id, { tripId: trip.id, seats: 1 } as never);
    await s.prisma.message.create({ data: { bookingId: booking.id, senderId: passenger.id, body: 'Bonjour, je suis devant.' } });
    await s.prisma.message.create({ data: { bookingId: booking.id, senderId: driver.id, body: 'Message du conducteur' } });
    const driverPhone = (await s.prisma.user.findUniqueOrThrow({ where: { id: driver.id } })).phone;

    const res = await api().get('/api/v1/me/export').set('Authorization', await auth(passenger.id));
    expect(res.status).toBe(200);
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body.format).toBe('covoiturage-export-1');
    expect(res.body.profile.id).toBe(passenger.id);
    expect(res.body.bookingsAsPassenger).toHaveLength(1);
    expect(res.body.bookingsAsPassenger[0].trip.originLabel).toBe('Cotonou');
    expect(res.body.messagesSent.map((m: { body: string }) => m.body)).toEqual(['Bonjour, je suis devant.']);
    expect(res.body.registeredDevices).toBe(1);

    const text = JSON.stringify(res.body);
    expect(text).not.toContain(driverPhone);
    expect(text).not.toContain('Message du conducteur');
    expect(text).not.toContain(`tok-${passenger.id}`);
    expect(text).not.toMatch(/refreshTokenHash|codeHash|storageKey/);

    const log = await s.prisma.auditLog.findFirst({ where: { actorId: passenger.id, action: 'DATA_EXPORTED' } });
    expect(log).not.toBeNull();
  });

  it('exige une connexion', async () => {
    expect((await api().get('/api/v1/me/export')).status).toBe(401);
  });
});
