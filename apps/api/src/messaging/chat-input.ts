import { BadRequestException } from '@nestjs/common';
import { MAX_BODY_LENGTH, PREDEFINED_MESSAGES } from './messages';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Un corps brut peut contenir des espaces superflus avant normalisation ; au-delà, il est refusé sans être traité. */
export const MAX_RAW_BODY_LENGTH = 2 * MAX_BODY_LENGTH;

const asRecord = (raw: unknown): Record<string, unknown> => (raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {});

/** Clé de message prédéfini connue (les propriétés du prototype comme `toString` ne comptent pas). */
export const isPredefinedKey = (key: unknown): key is keyof typeof PREDEFINED_MESSAGES => typeof key === 'string' && Object.hasOwn(PREDEFINED_MESSAGES, key);

function bookingIdOf(raw: Record<string, unknown>): string {
  if (typeof raw.bookingId !== 'string' || !UUID.test(raw.bookingId)) throw new BadRequestException('bookingId requis');
  return raw.bookingId;
}

export function parseJoin(raw: unknown): { bookingId: string } {
  return { bookingId: bookingIdOf(asRecord(raw)) };
}

/** Valide la charge d'un événement `send` reçu par WebSocket (aucun filtre HTTP n'y passe). */
export function parseSend(raw: unknown): { bookingId: string; body?: string; predefinedKey?: string } {
  const r = asRecord(raw);
  const bookingId = bookingIdOf(r);
  if (r.predefinedKey !== undefined && r.predefinedKey !== null) {
    if (!isPredefinedKey(r.predefinedKey)) throw new BadRequestException('Message prédéfini inconnu');
    return { bookingId, predefinedKey: r.predefinedKey };
  }
  if (typeof r.body !== 'string') throw new BadRequestException('Message vide');
  if (r.body.length > MAX_RAW_BODY_LENGTH) throw new BadRequestException(`Message trop long (${MAX_BODY_LENGTH} caractères maximum)`);
  return { bookingId, body: r.body };
}

/** Message d'erreur renvoyé au client : celui des erreurs HTTP métier, jamais le détail d'une erreur interne. */
export function ackErrorOf(e: unknown): string {
  const status = (e as { getStatus?: () => number } | null)?.getStatus?.();
  if (typeof status === 'number' && status < 500) return String((e as Error).message || 'Erreur');
  return 'Erreur interne';
}

/** Fenêtre glissante par clé (utilisateur) : refuse au-delà de `limit` événements par `windowMs`. */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();
  constructor(private readonly limit: number, private readonly windowMs: number) {}

  allow(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    if (recent.length >= this.limit) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) this.prune(now);
    return true;
  }

  private prune(now: number) {
    for (const [k, v] of this.hits) if (!v.some((t) => now - t < this.windowMs)) this.hits.delete(k);
  }
}
