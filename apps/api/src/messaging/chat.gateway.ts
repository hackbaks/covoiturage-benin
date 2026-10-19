import { Logger, OnModuleDestroy } from '@nestjs/common';
import { ConnectedSocket, MessageBody, OnGatewayInit, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { AuthUser, TokenVerifier } from '../auth/token-verifier';
import { PrismaService } from '../prisma/prisma.service';
import { RateLimiter, ackErrorOf, parseJoin, parseSend } from './chat-input';
import { MessagingService } from './messaging.service';

interface ChatSocket extends Socket {
  data: { user: AuthUser; token: string };
}

interface Ack {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
}

const errorOf = ackErrorOf;
/** Taille maximale d'une trame WebSocket : un message de chat tient largement dans 8 Ko. */
const MAX_FRAME_BYTES = 8 * 1024;
/** Les sockets dont la session est révoquée ou le compte suspendu sont coupés à cet intervalle. */
const SESSION_SWEEP_MS = 30_000;
const JOIN_LIMIT_PER_MINUTE = 30;
const SEND_LIMIT_PER_MINUTE = 40;
const TOO_MANY = 'Trop de requêtes, patientez un instant';

/**
 * Chat temps réel. L'authentification se fait dans un middleware, AVANT l'établissement de la
 * connexion (jeton d'accès dans `auth.token`) : un client non authentifié ne devient jamais « connecté ».
 * Chaque conversation est ensuite une salle dont l'accès est vérifié (participant de la réservation).
 * Les messages passent par le même service que l'API REST : mêmes règles, mêmes limites.
 */
@WebSocketGateway({ namespace: 'chat', maxHttpBufferSize: MAX_FRAME_BYTES })
export class ChatGateway implements OnGatewayInit, OnModuleDestroy {
  private readonly logger = new Logger(ChatGateway.name);
  private namespace: Namespace;
  private sweeper?: NodeJS.Timeout;
  private readonly joins = new RateLimiter(JOIN_LIMIT_PER_MINUTE, 60_000);
  private readonly sends = new RateLimiter(SEND_LIMIT_PER_MINUTE, 60_000);

  constructor(
    private readonly verifier: TokenVerifier,
    private readonly messaging: MessagingService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleDestroy() {
    if (this.sweeper) clearInterval(this.sweeper);
  }

  /** Coupe les sockets dont la session est révoquée ou dont le compte n'est plus actif, même s'ils ne font qu'écouter. */
  async sweepSessions(): Promise<number> {
    const sockets = [...(this.namespace?.sockets.values() ?? [])] as ChatSocket[];
    if (!sockets.length) return 0;
    const sessionIds = [...new Set(sockets.map((s) => s.data.user.sessionId))];
    const userIds = [...new Set(sockets.map((s) => s.data.user.id))];
    const [sessions, users] = await Promise.all([
      this.prisma.authSession.findMany({ where: { id: { in: sessionIds }, revokedAt: null }, select: { id: true } }),
      this.prisma.user.findMany({ where: { id: { in: userIds }, status: 'ACTIVE' }, select: { id: true } }),
    ]);
    const okSessions = new Set(sessions.map((s) => s.id));
    const okUsers = new Set(users.map((u) => u.id));
    let cut = 0;
    for (const s of sockets) {
      if (okSessions.has(s.data.user.sessionId) && okUsers.has(s.data.user.id)) continue;
      s.disconnect(true);
      cut++;
    }
    return cut;
  }

  afterInit(namespace: Namespace) {
    this.namespace = namespace;
    this.sweeper = setInterval(() => void this.sweepSessions().catch((e) => this.logger.warn(`Contrôle des sessions : ${(e as Error).message}`)), SESSION_SWEEP_MS);
    this.sweeper.unref();
    namespace.use(async (socket, next) => {
      try {
        const token = socket.handshake.auth?.token;
        if (typeof token !== 'string') throw new Error('jeton manquant');
        socket.data = { user: await this.verifier.verify(token), token };
        next();
      } catch {
        next(new Error('Non authentifié'));
      }
    });
  }

  @SubscribeMessage('join')
  async join(@ConnectedSocket() client: ChatSocket, @MessageBody() body: unknown): Promise<Ack> {
    try {
      if (!this.joins.allow(client.data.user.id)) return { ok: false, error: TOO_MANY };
      const { bookingId } = parseJoin(body);
      const user = await this.revalidate(client);
      await this.messaging.assertParticipant(user.id, bookingId);
      await client.join(`booking:${bookingId}`);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: errorOf(e) };
    }
  }

  @SubscribeMessage('send')
  async send(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() raw: unknown,
  ): Promise<Ack> {
    try {
      if (!this.sends.allow(client.data.user.id)) return { ok: false, error: TOO_MANY };
      const input = parseSend(raw);
      const user = await this.revalidate(client);
      const { message } = await this.messaging.send(user.id, input.bookingId, { body: input.body, predefinedKey: input.predefinedKey });
      this.namespace.to(`booking:${input.bookingId}`).emit('message', message);
      return { ok: true, message };
    } catch (e) {
      this.logger.debug(`send refusé : ${errorOf(e)}`);
      return { ok: false, error: errorOf(e) };
    }
  }

  /** Une session révoquée ou un compte suspendu coupe immédiatement le chat, sans attendre la reconnexion. */
  private async revalidate(client: ChatSocket): Promise<AuthUser> {
    try {
      return await this.verifier.verify(client.data.token);
    } catch (e) {
      // On laisse partir la réponse d'erreur avant de couper, pour que le client sache pourquoi.
      setTimeout(() => client.disconnect(true), 100).unref();
      throw e;
    }
  }
}
