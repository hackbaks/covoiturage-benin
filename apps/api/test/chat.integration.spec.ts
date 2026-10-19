/** Chat temps réel (Socket.IO) de bout en bout : vraie application, vraie base, vrais clients. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { io, Socket } from 'socket.io-client';

process.env.NODE_ENV = 'test';
process.env.REDIS_URL ??= 'redis://localhost:6379';
process.env.JWT_ACCESS_SECRET ??= 'a'.repeat(32);
process.env.JWT_REFRESH_SECRET ??= 'b'.repeat(32);
process.env.JOBS_ENABLED = 'false';

import { AppModule } from '../src/app.module';
import { ChatGateway } from '../src/messaging/chat.gateway';
import { PrismaService } from '../src/prisma/prisma.service';
import { Fixture, buildServices } from './helpers';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;

const emit = (socket: Socket, event: string, payload: unknown) =>
  new Promise<any>((resolve) => socket.emit(event, payload, resolve));

run('Chat Socket.IO', () => {
  let app: INestApplication;
  let url: string;
  const sockets: Socket[] = [];
  const s = buildServices();
  const fx = new Fixture(s);
  let jwt: JwtService;

  async function tokenFor(userId: string) {
    const session = await s.prisma.authSession.create({
      data: { userId, refreshTokenHash: 'x', expiresAt: new Date(Date.now() + 3_600_000) },
    });
    return { token: await jwt.signAsync({ sub: userId, sid: session.id }), sessionId: session.id };
  }

  const connect = (token?: string) =>
    new Promise<Socket>((resolve, reject) => {
      const socket = io(`${url}/chat`, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false });
      sockets.push(socket);
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', (e) => reject(new Error(e.message)));
      setTimeout(() => reject(new Error('délai de connexion')), 5000);
    });

  beforeAll(async () => {
    await s.prisma.$connect();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.listen(0);
    url = (await app.getUrl()).replace('[::1]', 'localhost');
    jwt = app.get(JwtService);
    void app.get(PrismaService);
  });

  afterAll(async () => {
    sockets.forEach((x) => x.close());
    await app.close();
    await fx.cleanup();
    await s.prisma.$disconnect();
  });

  async function conversation() {
    const driver = await fx.user({ driver: true });
    const pax = await fx.user();
    const trip = await fx.trip(driver);
    const booking = await s.bookings.create(pax.id, { tripId: trip.id });
    return { driver, pax, booking };
  }

  it('refuse une connexion sans jeton valide', async () => {
    await expect(connect()).rejects.toThrow('Non authentifié');
    await expect(connect('jeton.invalide.ici')).rejects.toThrow('Non authentifié');
  });

  it('livre un message en temps réel aux deux participants, masque les numéros, et persiste', async () => {
    const { driver, pax, booking } = await conversation();
    const a = await connect((await tokenFor(pax.id)).token);
    const b = await connect((await tokenFor(driver.id)).token);

    expect(await emit(a, 'join', { bookingId: booking.id })).toEqual({ ok: true });
    expect(await emit(b, 'join', { bookingId: booking.id })).toEqual({ ok: true });

    const received = new Promise<any>((resolve) => b.once('message', resolve));
    const ack = await emit(a, 'send', { bookingId: booking.id, body: 'Je suis là, tel 0197000000' });
    expect(ack.ok).toBe(true);

    const msg = await received;
    expect(msg.body).toBe('Je suis là, tel ••••••••');
    expect(msg.senderId).toBe(pax.id);
    expect(await s.prisma.message.count({ where: { bookingId: booking.id } })).toBe(1);

    const quick = await emit(b, 'send', { bookingId: booking.id, predefinedKey: 'WHERE' });
    expect(quick.ok).toBe(true);
    expect(quick.message.body).toBe('Où êtes-vous ?');
  });

  it("n'autorise pas un tiers à rejoindre la conversation ni à y écrire", async () => {
    const { booking } = await conversation();
    const intruder = await fx.user();
    const c = await connect((await tokenFor(intruder.id)).token);
    expect((await emit(c, 'join', { bookingId: booking.id })).ok).toBe(false);
    expect((await emit(c, 'send', { bookingId: booking.id, body: 'coucou' })).ok).toBe(false);
    expect(await s.prisma.message.count({ where: { bookingId: booking.id } })).toBe(0);
  });

  it('refuse un message quand la messagerie est fermée, sans le diffuser', async () => {
    const { driver, pax, booking } = await conversation();
    await s.bookings.reject(driver.id, booking.id);
    const a = await connect((await tokenFor(pax.id)).token);
    const ack = await emit(a, 'send', { bookingId: booking.id, body: 'bonjour' });
    expect(ack.ok).toBe(false);
    expect(ack.error).toContain('fermée');
  });

  it('coupe la connexion quand la session est révoquée', async () => {
    const { pax, booking } = await conversation();
    const { token, sessionId } = await tokenFor(pax.id);
    const a = await connect(token);
    const closed = new Promise<void>((resolve) => a.once('disconnect', () => resolve()));
    await s.prisma.authSession.update({ where: { id: sessionId }, data: { revokedAt: new Date() } });
    const ack = await emit(a, 'send', { bookingId: booking.id, body: 'encore là ?' });
    await closed;
    expect(ack.ok).toBe(false);
    expect(await s.prisma.message.count({ where: { bookingId: booking.id } })).toBe(0);
  });
  describe('entrées WebSocket (M4)', () => {
    it('refuse une clé de message prédéfini du prototype, un corps non textuel et un bookingId invalide, sans détail interne', async () => {
      const { pax, booking } = await conversation();
      const a = await connect((await tokenFor(pax.id)).token);
      const proto = await emit(a, 'send', { bookingId: booking.id, predefinedKey: 'toString' });
      expect(proto).toEqual({ ok: false, error: 'Message prédéfini inconnu' });
      expect((await emit(a, 'send', { bookingId: booking.id, body: { replace: 1 } })).ok).toBe(false);
      expect((await emit(a, 'send', { bookingId: booking.id, body: 'a'.repeat(1500) })).error).toContain('trop long');
      expect((await emit(a, 'send', { bookingId: 'x' })).error).toBe('bookingId requis');
      expect((await emit(a, 'join', null)).ok).toBe(false);
      expect(await s.prisma.message.count({ where: { bookingId: booking.id } })).toBe(0);
    });

    it('coupe la connexion d’un client qui envoie une trame énorme', async () => {
      const { pax, booking } = await conversation();
      const a = await connect((await tokenFor(pax.id)).token);
      const closed = new Promise<void>((resolve) => a.once('disconnect', () => resolve()));
      a.emit('send', { bookingId: booking.id, body: 'a'.repeat(200_000) });
      await closed;
      expect(await s.prisma.message.count({ where: { bookingId: booking.id } })).toBe(0);
    });

    it('limite le débit des demandes de salle par utilisateur', async () => {
      const { pax, booking } = await conversation();
      const a = await connect((await tokenFor(pax.id)).token);
      const acks: any[] = [];
      for (let i = 0; i < 35; i++) acks.push(await emit(a, 'join', { bookingId: booking.id }));
      expect(acks.slice(0, 30).every((x) => x.ok)).toBe(true);
      expect(acks[34]).toEqual({ ok: false, error: 'Trop de requêtes, patientez un instant' });
    });
  });

  describe('sessions révoquées (L1)', () => {
    it('coupe un socket déjà dans la salle dès la révocation de sa session ou la suspension du compte', async () => {
      const { pax, driver, booking } = await conversation();
      const gateway = app.get(ChatGateway);
      const p = await tokenFor(pax.id);
      const d = await tokenFor(driver.id);
      const a = await connect(p.token);
      const b = await connect(d.token);
      await emit(a, 'join', { bookingId: booking.id });
      await emit(b, 'join', { bookingId: booking.id });
      expect(await gateway.sweepSessions()).toBe(0);

      const aClosed = new Promise<void>((resolve) => a.once('disconnect', () => resolve()));
      await s.prisma.authSession.update({ where: { id: p.sessionId }, data: { revokedAt: new Date() } });
      expect(await gateway.sweepSessions()).toBe(1);
      await aClosed;

      const bClosed = new Promise<void>((resolve) => b.once('disconnect', () => resolve()));
      await s.prisma.user.update({ where: { id: driver.id }, data: { status: 'SUSPENDED' } });
      expect(await gateway.sweepSessions()).toBe(1);
      await bClosed;
    });
  });
});
