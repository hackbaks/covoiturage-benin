import { NextRequest, NextResponse } from 'next/server';
import { API_URL } from '@/lib/api-url';
import { buildCsp } from '@/lib/csp';
import { ACCESS_COOKIE, ACCESS_MAX_AGE, REFRESH_COOKIE, REFRESH_MAX_AGE, cookieOptions, isTokenPair, withCookie } from '@/lib/session';

const PUBLIC_PATHS = ['/login', '/logout'];

/**
 * Pour chaque requête : en-têtes de sécurité (CSP à jeton), accès réservé aux administrateurs connectés,
 * et rafraîchissement transparent du jeton d'accès.
 *
 * En cas d'échec du rafraîchissement, les cookies ne sont PAS effacés : deux requêtes simultanées peuvent
 * utiliser le même jeton de rafraîchissement, et la perdante ne doit pas effacer les cookies de la gagnante.
 */
export async function middleware(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, process.env.NODE_ENV === 'development');
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('x-pathname', req.nextUrl.pathname);
  requestHeaders.set('Content-Security-Policy', csp);

  const path = req.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.includes(path);
  let access = req.cookies.get(ACCESS_COOKIE)?.value;
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
  const isPrefetch = req.headers.get('next-router-prefetch') === '1' || req.headers.get('purpose') === 'prefetch';
  let renewed: { access: string; refresh: string } | null = null;

  if (!access && refresh && !isPrefetch && path !== '/logout') {
    try {
      const r = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: refresh }),
        signal: AbortSignal.timeout(8000),
      });
      const tokens = r.ok ? await r.json() : null;
      if (isTokenPair(tokens)) {
        renewed = { access: tokens.accessToken, refresh: tokens.refreshToken };
        access = tokens.accessToken;
        requestHeaders.set('cookie', withCookie(withCookie(req.headers.get('cookie'), ACCESS_COOKIE, tokens.accessToken), REFRESH_COOKIE, tokens.refreshToken));
      }
    } catch {
      // API injoignable : on laisse la page afficher son propre message d'erreur
    }
  }

  let res: NextResponse;
  if (!access && !isPublic) {
    res = NextResponse.redirect(new URL('/login', req.url));
  } else if (access && path === '/login') {
    res = NextResponse.redirect(new URL('/', req.url));
  } else {
    res = NextResponse.next({ request: { headers: requestHeaders } });
  }

  if (renewed) {
    res.cookies.set(ACCESS_COOKIE, renewed.access, cookieOptions(ACCESS_MAX_AGE));
    res.cookies.set(REFRESH_COOKIE, renewed.refresh, cookieOptions(REFRESH_MAX_AGE));
  }
  res.headers.set('Content-Security-Policy', csp);
  res.headers.set('Cache-Control', 'no-store'); // pages d'administration : jamais mises en cache
  return res;
}

export const config = {
  matcher: [{ source: '/((?!_next/static|_next/image|favicon.ico).*)', missing: [{ type: 'header', key: 'next-router-prefetch' }] }],
};
