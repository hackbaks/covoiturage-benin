import { Injectable, Logger } from '@nestjs/common';

export interface PushResult {
  delivered: number;
  /** Jetons refusés définitivement par le fournisseur (appareil désinstallé) : à supprimer. */
  invalidTokens: string[];
}

/** Contrat commun aux fournisseurs de notifications push (Firebase Cloud Messaging, simulation). */
export abstract class PushProvider {
  abstract send(tokens: string[], title: string, body: string, data?: Record<string, string>): Promise<PushResult>;
}

/** Développement : écrit les notifications dans les logs. Interdit en production. */
@Injectable()
export class ConsolePushProvider extends PushProvider {
  private readonly logger = new Logger('ConsolePush');

  async send(tokens: string[], title: string, body: string): Promise<PushResult> {
    this.logger.log(`[push simulé] ${tokens.length} appareil(s) — ${title} : ${body}`);
    return { delivered: tokens.length, invalidTokens: [] };
  }
}

/** Sous-ensemble de firebase-admin utilisé ici ; permet de tester sans réseau. */
export interface FcmMessaging {
  sendEachForMulticast(message: {
    tokens: string[];
    notification: { title: string; body: string };
    data?: Record<string, string>;
    android?: { priority: 'high' };
  }): Promise<{ responses: { success: boolean; error?: { code?: string } }[] }>;
}

const DEAD_TOKEN_CODES = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

@Injectable()
export class FcmPushProvider extends PushProvider {
  constructor(private readonly messaging: FcmMessaging) {
    super();
  }

  async send(tokens: string[], title: string, body: string, data?: Record<string, string>): Promise<PushResult> {
    if (!tokens.length) return { delivered: 0, invalidTokens: [] };
    const res = await this.messaging.sendEachForMulticast({
      tokens,
      notification: { title, body },
      data,
      android: { priority: 'high' },
    });
    const invalidTokens: string[] = [];
    let delivered = 0;
    res.responses.forEach((r, i) => {
      if (r.success) delivered++;
      else if (r.error?.code && DEAD_TOKEN_CODES.has(r.error.code)) invalidTokens.push(tokens[i]);
    });
    if (delivered === 0 && invalidTokens.length < tokens.length) {
      // Échec transitoire (réseau, quota) : on laisse l'appelant retenter.
      throw new Error('Échec FCM');
    }
    return { delivered, invalidTokens };
  }
}
