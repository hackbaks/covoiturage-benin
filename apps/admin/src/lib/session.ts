/**
 * Cookies de session. Les jetons ne sont lisibles que par le serveur Next (httpOnly) : le navigateur
 * ne parle jamais directement à l'API, et aucun jeton n'est accessible au JavaScript de la page.
 */
export const ACCESS_COOKIE = 'cb_access';
export const REFRESH_COOKIE = 'cb_refresh';
/** Numéro en cours de connexion (cookie court, httpOnly). */
export const LOGIN_PHONE_COOKIE = 'cb_login_phone';

/** Durée de vie du jeton d'accès, un peu inférieure à celle du JWT (15 min) pour rafraîchir avant l'échec. */
export const ACCESS_MAX_AGE = 14 * 60;
/** Une session d'administration ne dure pas plus de 12 h (comme ADMIN_SESSION_MAX_HOURS côté API). */
export const REFRESH_MAX_AGE = 12 * 3600;

export interface CookieOptions {
  httpOnly: true;
  sameSite: 'strict';
  secure: boolean;
  path: string;
  maxAge: number;
}

export function cookieOptions(maxAge: number, production = process.env.NODE_ENV === 'production'): CookieOptions {
  return { httpOnly: true, sameSite: 'strict', secure: production, path: '/', maxAge };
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
