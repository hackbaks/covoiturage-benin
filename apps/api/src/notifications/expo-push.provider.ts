import { Injectable, Logger } from '@nestjs/common';
import { PushProvider, PushResult } from './push.provider';

const ENDPOINT = 'https://exp.host/--/api/v2/push/send';
const CHUNK = 100; // limite du service Expo par requête
const TOKEN = /^Expo(nent)?PushToken\[[^\]\s]+\]$/;

type FetchLike = typeof fetch;
interface Ticket {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

/**
 * Envoi via le service de notifications d'Expo : fonctionne pour Android ET iOS sans configuration Firebase native
 * dans l'application (Expo relaie vers FCM / APNs). L'application enregistre un « jeton Expo ».
 *
 * Limite assumée : seuls les « tickets » (acceptation par Expo) sont lus ; les « reçus » différés qui signalent un
 * appareil désinstallé ne sont pas interrogés. Un jeton mort est donc nettoyé au plus tôt à l'erreur suivante.
 */
@Injectable()
export class ExpoPushProvider extends PushProvider {
  private readonly logger = new Logger(ExpoPushProvider.name);

  constructor(
    private readonly accessToken?: string,
    private readonly http: FetchLike = fetch,
  ) {
    super();
  }

  async send(tokens: string[], title: string, body: string, data?: Record<string, string>): Promise<PushResult> {
    const valid = tokens.filter((t) => TOKEN.test(t));
    // Un jeton qui n'est pas un jeton Expo ne le deviendra jamais : on le déclare mort pour qu'il soit supprimé.
    const invalidTokens = tokens.filter((t) => !TOKEN.test(t));
    if (!valid.length) return { delivered: 0, invalidTokens };

    let delivered = 0;
    let transientFailures = 0;
    for (let i = 0; i < valid.length; i += CHUNK) {
      const batch = valid.slice(i, i + CHUNK);
      const tickets = await this.post(batch.map((to) => ({ to, title, body, data, sound: 'default', priority: 'high', channelId: 'default' })));
      tickets.forEach((t, k) => {
        if (t.status === 'ok') delivered++;
        else if (t.details?.error === 'DeviceNotRegistered') invalidTokens.push(batch[k]);
        else transientFailures++;
      });
    }
    // Rien de livré et des échecs qui ne sont pas des jetons morts : l'appelant doit retenter plus tard.
    if (delivered === 0 && transientFailures > 0) throw new Error('Échec Expo Push');
    return { delivered, invalidTokens };
  }

  private async post(messages: unknown[]): Promise<Ticket[]> {
    const res = await this.http(ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(this.accessToken ? { Authorization: `Bearer ${this.accessToken}` } : {}),
      },
      body: JSON.stringify(messages),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      this.logger.warn(`Expo Push : HTTP ${res.status}`);
      throw new Error(`Expo Push HTTP ${res.status}`);
    }
    const json = (await res.json()) as { data?: Ticket[] };
    if (!Array.isArray(json.data) || json.data.length !== messages.length) throw new Error('Réponse Expo Push inattendue');
    return json.data;
  }
}
