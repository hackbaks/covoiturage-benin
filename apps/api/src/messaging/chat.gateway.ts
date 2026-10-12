import { Logger } from '@nestjs/common';
import { ConnectedSocket, MessageBody, OnGatewayInit, SubscribeMessage, WebSocketGateway } from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import { AuthUser, TokenVerifier } from '../auth/token-verifier';
import { MessagingService } from './messaging.service';

interface ChatSocket extends Socket {
  data: { user: AuthUser; token: string };
}

interface Ack {
  ok: boolean;
  error?: string;
  [key: string]: unknown;
}

const errorOf = (e: unknown) => ((e as { message?: string }).message ?? 'Erreur').toString();

/**
 * Chat temps réel. L'authentification se fait dans un middleware, AVANT l'établissement de la
 * connexion (jeton d'accès dans `auth.token`) : un client non authentifié ne devient jamais « connecté ».
 * Chaque conversation est ensuite une salle dont l'accès est vérifié (participant de la réservation).
 * Les messages passent par le même service que l'API REST : mêmes règles, mêmes limites.
 */
@WebSocketGateway({ namespace: 'chat' })
export class ChatGateway implements OnGatewayInit {
  private readonly logger = new Logger(ChatGateway.name);
  private namespace: Namespace;

  constructor(
    private readonly verifier: TokenVerifier,
    private readonly messaging: MessagingService,
  ) {}

  afterInit(namespace: Namespace) {
    this.namespace = namespace;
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
  async join(@ConnectedSocket() client: ChatSocket, @MessageBody() body: { bookingId?: string }): Promise<Ack> {
    try {
      const user = await this.revalidate(client);
      if (typeof body?.bookingId !== 'string') return { ok: false, error: 'bookingId requis' };
      await this.messaging.assertParticipant(user.id, body.bookingId);
      await client.join(`booking:${body.bookingId}`);
      return { ok: true };
    } catch (e) {
      return { ok: false, error: errorOf(e) };
    }
  }

  @SubscribeMessage('send')
  async send(
    @ConnectedSocket() client: ChatSocket,
    @MessageBody() body: { bookingId?: string; body?: string; predefinedKey?: string },
  ): Promise<Ack> {
    try {
      const user = await this.revalidate(client);
      if (typeof body?.bookingId !== 'string') return { ok: false, error: 'bookingId requis' };
      const { message } = await this.messaging.send(user.id, body.bookingId, { body: body.body, predefinedKey: body.predefinedKey });
      this.namespace.to(`booking:${body.bookingId}`).emit('message', message);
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
