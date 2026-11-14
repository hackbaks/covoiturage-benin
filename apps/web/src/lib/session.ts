/**
 * Cookies de session de l'application web. Les jetons ne sont lisibles que par le serveur Next (httpOnly) :
 * le navigateur ne parle jamais directement à l'API et aucun jeton n'est accessible au JavaScript de la page
 * (une faille d'injection de script ne peut donc pas les voler).
 */
export const ACCESS_COOKIE = 'cb_app_access';
export const REFRESH_COOKIE = 'cb_app_refresh';

/** Un peu inférieur à la durée du JWT d'accès (15 min) pour rafraîchir avant l'échec. */
export const ACCESS_MAX_AGE = 14 * 60;
/** Identique à REFRESH_TTL_DAYS de l'API (30 jours par défaut). */
export const REFRESH_MAX_AGE = 30 * 24 * 3600;

export interface CookieOptions {
  httpOnly: true;
  sameSite: 'lax' | 'strict';
  secure: boolean;
  path: string;
  maxAge: number;
}

/**
 * `lax` (et non `strict`) : l'application s'ouvre depuis des liens extérieurs (SMS, partage de trajet) et
 * l'utilisateur doit y rester connecté. Les requêtes d'écriture du relais vérifient en plus l'origine.
 */
export function cookieOptions(maxAge: number, production = process.env.NODE_ENV === 'production'): CookieOptions {
  return { httpOnly: true, sameSite: 'lax', secure: production, path: '/', maxAge };
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export function isTokenPair(v: unknown): v is TokenPair {
  const t = v as Partial<TokenPair> | null;
  return !!t && typeof t.accessToken === 'string' && typeof t.refreshToken === 'string';
}

/** Insère ou remplace un cookie dans un en-tête `Cookie` (pour transmettre le jeton rafraîchi à la requête en cours). */
export function withCookie(header: string | null, name: string, value: string): string {
  const parts = (header ?? '').split(';').map((p) => p.trim()).filter((p) => p && !p.startsWith(`${name}=`));
  parts.push(`${name}=${value}`);
  return parts.join('; ');
}

/** Requête d'écriture (POST, PUT, PATCH, DELETE) : l'origine doit être celle du site (défense contre les requêtes intersites). */
export function isSameOrigin(origin: string | null, host: string | null): boolean {
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
