import { ApiError, messageFromBody, NETWORK_MESSAGE, TIMEOUT_MESSAGE } from './errors';

/**
 * Client HTTP du navigateur. Il ne parle jamais à l'API directement : les données passent par le relais (`/relais/…`)
 * et la connexion par ses routes dédiées. Les jetons sont dans des cookies httpOnly, invisibles ici.
 */
type Fetch = typeof fetch;

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  /** Clé d'idempotence : une action rejouée (double clic, réseau coupé) ne doit pas être exécutée deux fois (réservation, paiement). */
  idempotencyKey?: string;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** Réponse en texte brut (export CSV) au lieu de JSON. */
  text?: boolean;
}

/** Les écrans connaissent le chemin de l'API (`/trips/123`), pas le relais. */
export const relayUrl = (path: string, query?: RequestOptions['query']): string => {
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  const qs = params.toString();
  return `/relais/${path.replace(/^\/+/, '')}${qs ? `?${qs}` : ''}`;
};

/** Nouvelle clé d'idempotence (à créer UNE fois par intention de l'utilisateur, pas à chaque tentative). */
export const newIdempotencyKey = (): string => crypto.randomUUID();

async function send<T>(url: string, opts: RequestOptions, doFetch: Fetch, onUnauthorized?: () => void): Promise<T> {
  const headers: Record<string, string> = { Accept: opts.text ? 'text/csv, text/plain' : 'application/json' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.idempotencyKey) headers['Idempotency-Key'] = opts.idempotencyKey;

  const timeout = AbortSignal.timeout(opts.timeoutMs ?? 20_000);
  let res: Response;
  try {
    res = await doFetch(url, {
      method: opts.method ?? 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      credentials: 'same-origin',
      signal: opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout,
    });
  } catch (e) {
    if (opts.signal?.aborted) throw e; // annulation voulue par l'écran : pas une erreur à afficher
    throw new ApiError(0, (e as Error).name === 'TimeoutError' ? TIMEOUT_MESSAGE : NETWORK_MESSAGE);
  }

  if (res.status === 204) return undefined as T;
  const text = await res.text();
  const data: unknown = !text ? null : opts.text && res.ok ? text : safeJson(text);
  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    throw new ApiError(res.status, messageFromBody(res.status, data));
  }
  return data as T;
}

const safeJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** Session terminée (le relais a effacé les cookies) : retour à la connexion, en gardant la page d'origine. */
function toLogin() {
  if (typeof window === 'undefined' || window.location.pathname.startsWith('/app/connexion')) return;
  window.location.assign(`/app/connexion?retour=${encodeURIComponent(window.location.pathname)}`);
}

/** Appel d'une route de l'API au nom de l'utilisateur connecté. */
export const api = <T = unknown>(path: string, opts: RequestOptions = {}, doFetch: Fetch = fetch): Promise<T> => send<T>(relayUrl(path, opts.query), opts, doFetch, toLogin);

/** Appel d'une route de connexion du site (`/connexion/code`, `/connexion/verifier`, `/deconnexion`) : un 401 y signifie « code refusé », pas « session expirée ». */
export const authCall = <T = unknown>(path: string, body?: unknown, doFetch: Fetch = fetch): Promise<T> => send<T>(path, { method: 'POST', body: body ?? {} }, doFetch);
