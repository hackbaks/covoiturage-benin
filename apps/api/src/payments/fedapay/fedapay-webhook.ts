import { createHmac, timingSafeEqual } from 'node:crypto';

/** Tolérance d'horodatage par défaut du SDK officiel : un webhook plus ancien est rejeté (rejeu). */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

export class WebhookSignatureError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WebhookSignatureError';
  }
}

/**
 * Vérifie la signature d'un webhook FedaPay, comme `Webhook.constructEvent` du SDK officiel (fedapay-node, src/Webhook.ts) :
 * - en-tête `X-FEDAPAY-SIGNATURE` de la forme « t=<horodatage>,s=<hex> » (plusieurs « s= » possibles) ;
 * - signature = HMAC-SHA256, clé = secret du point de terminaison (« wh_… », différent entre test et réel),
 *   message = « <horodatage>.<corps brut> » ;
 * - comparaison en temps constant, horodatage refusé au-delà de la tolérance.
 * `rawBody` doit être le corps TEL QUE REÇU (octets), jamais un JSON re-sérialisé.
 */
export function verifyWebhook(rawBody: string | Buffer, header: string | undefined, secret: string, nowMs = Date.now(), toleranceSeconds = WEBHOOK_TOLERANCE_SECONDS): void {
  if (!secret) throw new WebhookSignatureError('Secret de webhook non configuré');
  if (typeof header !== 'string' || !header) throw new WebhookSignatureError('En-tête de signature absent');
  const payload = Buffer.isBuffer(rawBody) ? rawBody.toString('utf8') : rawBody;

  let timestamp = -1;
  const signatures: string[] = [];
  for (const item of header.split(',')) {
    const eq = item.indexOf('=');
    if (eq < 0) continue;
    const key = item.slice(0, eq).trim();
    const value = item.slice(eq + 1).trim();
    if (key === 't') timestamp = Number.parseInt(value, 10);
    if (key === 's') signatures.push(value);
  }
  if (!Number.isFinite(timestamp) || timestamp < 0) throw new WebhookSignatureError("Horodatage absent de l'en-tête de signature");
  if (signatures.length === 0) throw new WebhookSignatureError('Aucune signature de schéma « s »');

  const expected = createHmac('sha256', secret).update(`${timestamp}.${payload}`, 'utf8').digest('hex');
  const expectedBuf = Buffer.from(expected, 'utf8');
  const found = signatures.some((s) => {
    const buf = Buffer.from(s, 'utf8');
    return buf.length === expectedBuf.length && timingSafeEqual(buf, expectedBuf);
  });
  if (!found) throw new WebhookSignatureError('Signature invalide');

  const ageSeconds = Math.floor(nowMs / 1000) - timestamp;
  if (toleranceSeconds > 0 && ageSeconds > toleranceSeconds) throw new WebhookSignatureError('Horodatage hors tolérance (webhook trop ancien)');
}

/**
 * Identifiant de la transaction concernée par un événement. La forme exacte de la charge utile n'est pas documentée : on ne s'en
 * sert QUE pour savoir quelle transaction relire. Le statut qui fait foi est toujours relu auprès de l'API (la documentation
 * FedaPay le recommande), jamais pris dans le webhook.
 */
export function transactionIdFromEvent(event: unknown): string | null {
  if (!event || typeof event !== 'object') return null;
  const e = event as Record<string, unknown>;
  const name = typeof e.name === 'string' ? e.name : typeof e.type === 'string' ? e.type : '';
  if (!name.startsWith('transaction.')) return null;
  const entity = e.entity as Record<string, unknown> | undefined;
  const candidates = [entity?.id, e.object_id, (entity?.transaction as Record<string, unknown> | undefined)?.id];
  for (const c of candidates) if (typeof c === 'number' || (typeof c === 'string' && /^\d+$/.test(c))) return String(c);
  return null;
}
