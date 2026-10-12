import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { errorMessage } from './errors';
import { FLASH_COOKIE, FLASH_MAX_AGE, Flash, encodeFlash } from './flash';
import { ACCESS_COOKIE } from './session';

import { API_URL } from './api-url';

export interface ApiResult<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: string | null;
}

type Query = Record<string, string | number | boolean | undefined | null>;

function withQuery(path: string, query?: Query) {
  if (!query) return path;
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
  const s = qs.toString();
  return s ? `${path}?${s}` : path;
}

/** Appel de l'API avec le jeton de la session. Ne lève pas d'exception sur une erreur métier. */
export async function api<T = unknown>(path: string, init: { method?: string; body?: unknown; query?: Query } = {}): Promise<ApiResult<T>> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) redirect('/login');

  let res: Response;
  try {
    res = await fetch(`${API_URL}${withQuery(path, init.query)}`, {
      method: init.method ?? 'GET',
      headers: { Authorization: `Bearer ${token}`, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    return { ok: false, status: 503, data: null, error: 'Le serveur est injoignable. Réessayez dans un instant.' };
  }

  const body = await res.json().catch(() => null);
  if (res.status === 401) redirect('/login');
  // Session d'administration trop ancienne : on la ferme pour imposer une nouvelle connexion par OTP.
  if (res.status === 403 && (body as { code?: string } | null)?.code === 'REAUTH_REQUIRED') redirect('/logout?reason=reauth');

  if (!res.ok) return { ok: false, status: res.status, data: null, error: errorMessage(res.status, body) };
  return { ok: true, status: res.status, data: body as T, error: null };
}

/** Variante pour les pages de lecture : une erreur d'API affiche un message plutôt qu'une page vide. */
export async function apiOrThrow<T = unknown>(path: string, query?: Query): Promise<T> {
  const r = await api<T>(path, { query });
  if (!r.ok) throw new Error(r.error ?? 'Erreur');
  return r.data as T;
}

/** Enregistre un message à afficher à la page suivante (effacé par le navigateur une fois affiché). */
export async function setFlash(flash: Flash) {
  (await cookies()).set(FLASH_COOKIE, encodeFlash(flash), { sameSite: 'strict', path: '/', maxAge: FLASH_MAX_AGE, secure: process.env.NODE_ENV === 'production' });
}

/** Termine une action : message de résultat puis retour à la page indiquée. */
export async function finish<T>(result: ApiResult<T>, okText: string, to: string): Promise<never> {
  await setFlash(result.ok ? { type: 'ok', text: okText } : { type: 'err', text: result.error ?? 'Erreur' });
  redirect(to);
}
