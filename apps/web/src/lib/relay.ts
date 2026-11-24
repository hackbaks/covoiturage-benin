import { API_URL } from './api-url';
import { ACCESS_COOKIE, ACCESS_MAX_AGE, REFRESH_COOKIE, REFRESH_MAX_AGE, isSameOrigin, isTokenPair, type TokenPair } from './session';

/** Routes de l'API que le navigateur n'a pas à appeler : administration, authentification (gérée par ses propres routes), documentation. */
const BLOCKED = /^(admin|auth|docs|health)(\/|$)/;
const WRITE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export interface RelayInput {
  method: string;
  /** Chemin de l'API sans préfixe (`trips/123`). */
  path: string;
  search: string;
  headers: { contentType: string | null; origin: string | null; host: string | null; idempotencyKey: string | null; accept: string | null };
  /** Adresse IP du visiteur (déjà validée), transmise à l'API pour que ses limites de débit s'appliquent à ce visiteur et non au serveur du site. */
  clientIp?: string | null;
  body: ArrayBuffer | null;
  cookies: { access?: string; refresh?: string };
}

export interface RelayOutput {
  status: number;
  body: ArrayBuffer | null;
  contentType: string | null;
  /** Nouveaux jetons à poser en cookies (rafraîchissement), ou `clear` si la session est terminée. */
  tokens?: TokenPair;
  clear?: boolean;
}

type Fetch = typeof fetch;

export const isAllowedPath = (p: string) => p.length > 0 && !p.includes('..') && !p.includes('//') && !BLOCKED.test(p);

async function refresh(refreshToken: string, doFetch: Fetch, clientIp?: string | null): Promise<{ tokens?: TokenPair; rejected: boolean }> {
  try {
    const r = await doFetch(`${API_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(clientIp ? { 'X-Forwarded-For': clientIp } : {}) },
      body: JSON.stringify({ refreshToken }),
      signal: AbortSignal.timeout(8000),
    });
    if (r.ok) {
      const t: unknown = await r.json();
      if (isTokenPair(t)) return { tokens: { accessToken: t.accessToken, refreshToken: t.refreshToken }, rejected: false };
    }
    // Jeton refusé = session terminée. Une panne du serveur (5xx) ne doit PAS déconnecter l'utilisateur.
    // 400 : jeton mal formé (cookie corrompu), jamais valable : même traitement qu'un refus.
    return { rejected: r.status === 400 || r.status === 401 || r.status === 403 };
  } catch {
    return { rejected: false };
  }
}

/**
 * Transmet une requête à l'API au nom de l'utilisateur connecté : le jeton vient d'un cookie httpOnly, jamais du navigateur.
 * Renouvelle le jeton d'accès (avant l'appel s'il manque, après un 401 sinon) et le signale à l'appelant pour qu'il pose les cookies.
 */
export async function relay(input: RelayInput, doFetch: Fetch = fetch): Promise<RelayOutput> {
  if (!isAllowedPath(input.path)) return { status: 404, body: null, contentType: null };
  if (WRITE.has(input.method) && !isSameOrigin(input.headers.origin, input.headers.host)) return { status: 403, body: null, contentType: null };
  if (!input.cookies.access && !input.cookies.refresh) return { status: 401, body: null, contentType: null };

  // Un jeton d'accès qui n'a pas la forme d'un JWT (cookie corrompu) est ignoré : renouvelé ou, à défaut, session terminée.
  let access = input.cookies.access && /^[\w-]+\.[\w-]+\.[\w-]+$/.test(input.cookies.access) ? input.cookies.access : undefined;
  let renewed: TokenPair | undefined;
  let refreshToken = input.cookies.refresh;

  const renew = async (): Promise<boolean | 'rejected'> => {
    if (!refreshToken) return 'rejected';
    const r = await refresh(refreshToken, doFetch, input.clientIp);
    if (!r.tokens) return r.rejected ? 'rejected' : false;
    renewed = r.tokens;
    access = r.tokens.accessToken;
    refreshToken = r.tokens.refreshToken;
    return true;
  };

  if (!access) {
    const r = await renew();
    if (r === 'rejected') return { status: 401, body: null, contentType: null, clear: true };
    if (!r) return { status: 503, body: null, contentType: null };
  }

  const call = () => {
    const headers: Record<string, string> = { Authorization: `Bearer ${access}` };
    if (input.headers.contentType) headers['Content-Type'] = input.headers.contentType;
    if (input.headers.idempotencyKey) headers['Idempotency-Key'] = input.headers.idempotencyKey;
    if (input.headers.accept) headers.Accept = input.headers.accept;
    if (input.clientIp) headers['X-Forwarded-For'] = input.clientIp;
    return doFetch(`${API_URL}/${input.path}${input.search}`, {
      method: input.method,
      headers,
      body: input.body && input.method !== 'GET' && input.method !== 'HEAD' ? input.body : undefined,
      signal: AbortSignal.timeout(20_000),
    });
  };

  // Connexion coupée ou délai dépassé en plein appel : 502 / 504, jamais une exception non rattrapée (500 générique).
  // Pour une écriture (paiement, réservation) l'issue est alors INCONNUE : l'écran doit garder sa clé d'idempotence et inviter à relancer.
  const safeCall = async (): Promise<Response | null> => {
    try {
      return await call();
    } catch (e) {
      lastFailure = (e as Error).name === 'TimeoutError' ? 504 : 502;
      return null;
    }
  };
  let lastFailure = 502;
  let res = await safeCall();
  if (res && res.status === 401) {
    const r = await renew();
    if (r === 'rejected') return { status: 401, body: null, contentType: null, clear: true };
    if (r) res = await safeCall();
  }
  if (!res) return { status: lastFailure, body: null, contentType: null, ...(renewed ? { tokens: renewed } : {}) };
  const out: RelayOutput = { status: res.status, body: await res.arrayBuffer(), contentType: res.headers.get('content-type') };
  if (renewed) out.tokens = renewed;
  return out;
}

export const cookieNames = { access: ACCESS_COOKIE, refresh: REFRESH_COOKIE, accessMaxAge: ACCESS_MAX_AGE, refreshMaxAge: REFRESH_MAX_AGE };
