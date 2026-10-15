import { createHash, createHmac, timingSafeEqual } from 'crypto';

/** Tolérance d'horodatage d'un webhook signé : au-delà, l'évènement est rejeté (anti-rejeu). */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

const hex = (buf: Buffer) => buf.toString('hex');

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** En-tête `X-Signature` : `t=<secondes>,v1=<hmac-sha256(secret, "t.corps")>`. */
export function signWebhook(secret: string, timestampSeconds: number, rawBody: Buffer | string): string {
  const body = typeof rawBody === 'string' ? Buffer.from(rawBody) : rawBody;
  const mac = createHmac('sha256', secret).update(`${timestampSeconds}.`).update(body).digest();
  return `t=${timestampSeconds},v1=${hex(mac)}`;
}

export type SignatureCheck = { ok: true; timestamp: number } | { ok: false; reason: string };

export function checkWebhookSignature(secret: string, header: string | undefined, rawBody: Buffer, now: Date): SignatureCheck {
  if (!header) return { ok: false, reason: 'Signature absente' };
  const parts = Object.fromEntries(header.split(',').map((p) => p.trim().split('=') as [string, string]));
  const timestamp = Number(parts.t);
  if (!Number.isInteger(timestamp) || !parts.v1) return { ok: false, reason: 'Signature mal formée' };
  const age = Math.abs(Math.floor(now.getTime() / 1000) - timestamp);
  if (age > WEBHOOK_TOLERANCE_SECONDS) return { ok: false, reason: 'Évènement trop ancien ou horodatage futur (rejeu possible)' };
  const expected = signWebhook(secret, timestamp, rawBody).split('v1=')[1];
  return safeEqual(expected, parts.v1) ? { ok: true, timestamp } : { ok: false, reason: 'Signature invalide' };
}

/** Jeton de rappel (callback) de l'URL transmise à un opérateur qui ne signe pas ses rappels (MTN) : HMAC du nom du connecteur. */
export function callbackToken(secret: string, provider: string): string {
  return hex(createHmac('sha256', secret).update(`callback:${provider}`).digest());
}

export function checkCallbackToken(secret: string, provider: string, token: unknown): boolean {
  return typeof token === 'string' && safeEqual(callbackToken(secret, provider), token);
}

/** Identifiant d'évènement d'un opérateur sans identifiant propre : empreinte du corps reçu. */
export function bodyFingerprint(rawBody: Buffer): string {
  return createHash('sha256').update(rawBody).digest('hex');
}
