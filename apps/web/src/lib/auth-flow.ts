import { API_URL } from './api-url';
import { messageFromBody, NETWORK_MESSAGE } from './errors';
import { normalizePhone } from './phone';
import { isSameOrigin, isTokenPair, type TokenPair } from './session';

type Fetch = typeof fetch;
export interface Origin {
  origin: string | null;
  host: string | null;
  /** Adresse IP du visiteur (validée) : l'API y applique ses limites d'envoi de codes et de tentatives. */
  clientIp?: string | null;
}

export type AuthResult<T = object> = ({ ok: true } & T) | { ok: false; status: number; message: string };

const fail = (status: number, message: string): AuthResult<never> => ({ ok: false, status, message });

async function post(path: string, body: unknown, doFetch: Fetch, clientIp?: string | null): Promise<Response | null> {
  try {
    return await doFetch(`${API_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(clientIp ? { 'X-Forwarded-For': clientIp } : {}) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return null;
  }
}

async function errorOf(res: Response): Promise<AuthResult<never>> {
  const data: unknown = await res.json().catch(() => null);
  return fail(res.status, messageFromBody(res.status, data));
}

/** Envoie le code SMS. Le numéro est normalisé ici : le serveur ne reçoit jamais autre chose que du E.164. */
export async function requestCode(input: { phone?: unknown } & Origin, doFetch: Fetch = fetch): Promise<AuthResult<{ phone: string }>> {
  if (!isSameOrigin(input.origin, input.host)) return fail(403, 'Requête refusée.');
  const phone = typeof input.phone === 'string' ? normalizePhone(input.phone) : null;
  if (!phone) return fail(400, 'Numéro invalide. Exemple : 01 97 00 00 00');
  const res = await post('/auth/otp/request', { phone }, doFetch, input.clientIp);
  if (!res) return fail(503, NETWORK_MESSAGE);
  return res.ok ? { ok: true, phone } : errorOf(res);
}

/** Vérifie le code. En cas de succès, les jetons sont à poser en cookies httpOnly par l'appelant. */
export async function verifyCode(input: { phone?: unknown; code?: unknown } & Origin, doFetch: Fetch = fetch): Promise<AuthResult<{ tokens: TokenPair }>> {
  if (!isSameOrigin(input.origin, input.host)) return fail(403, 'Requête refusée.');
  const phone = typeof input.phone === 'string' ? normalizePhone(input.phone) : null;
  const code = typeof input.code === 'string' ? input.code.replace(/\s/g, '') : '';
  if (!phone) return fail(400, 'Numéro invalide.');
  if (!/^\d{6}$/.test(code)) return fail(400, 'Le code comporte 6 chiffres.');
  const res = await post('/auth/otp/verify', { phone, code, deviceInfo: 'web' }, doFetch, input.clientIp);
  if (!res) return fail(503, NETWORK_MESSAGE);
  if (!res.ok) return errorOf(res);
  const tokens: unknown = await res.json().catch(() => null);
  if (!isTokenPair(tokens)) return fail(502, 'Réponse inattendue du serveur. Réessayez.');
  return { ok: true, tokens: { accessToken: tokens.accessToken, refreshToken: tokens.refreshToken } };
}

/** Révoque la session côté serveur au mieux : l'utilisateur est déconnecté localement dans tous les cas. */
export async function revokeSession(refreshToken: string | undefined, doFetch: Fetch = fetch): Promise<void> {
  if (refreshToken) await post('/auth/logout', { refreshToken }, doFetch);
}
