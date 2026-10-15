import { createHash } from 'crypto';

export type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body?: string; signal?: AbortSignal }) => Promise<{
  status: number;
  text(): Promise<string>;
}>;

export interface HttpReply {
  status: number;
  /** Corps JSON décodé, ou `null` s'il est vide ou illisible. */
  json: Record<string, unknown> | null;
}

/**
 * Appel HTTP vers un opérateur avec délai maximal. Toute réponse HTTP (même 4xx/5xx) est restituée ; seule
 * l'absence de réponse (réseau, délai dépassé) lève une exception, ce que l'appelant interprète comme
 * « résultat inconnu » et reprend avec la même clé d'idempotence.
 */
export async function requestJson(
  fetchImpl: FetchLike,
  url: string,
  init: { method: string; headers: Record<string, string>; body?: unknown; timeoutMs: number },
): Promise<HttpReply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init.timeoutMs);
  try {
    const res = await fetchImpl(url, {
      method: init.method,
      headers: { Accept: 'application/json', ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...init.headers },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: controller.signal,
    });
    const text = await res.text();
    let json: Record<string, unknown> | null = null;
    if (text) {
      try {
        const parsed: unknown = JSON.parse(text);
        json = parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
      } catch {
        json = null;
      }
    }
    return { status: res.status, json };
  } catch (e) {
    if (controller.signal.aborted) throw new Error(`Délai dépassé (${init.timeoutMs} ms) : ${new URL(url).host}`);
    throw new Error(`Opérateur injoignable (${new URL(url).host}) : ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}

/** UUID stable dérivé d'une clé : MTN exige un UUID en `X-Reference-Id`, nos clés d'idempotence sont des chaînes libres. */
export function uuidFromKey(key: string): string {
  const h = createHash('sha256').update(key).digest('hex');
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

/** MSISDN au format opérateur : chiffres seulement, indicatif 229 (Bénin) ajouté s'il manque. */
export function toMsisdn(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  return digits.startsWith('229') ? digits : `229${digits}`;
}
