import { NextRequest, NextResponse } from 'next/server';
import { buildCsp, storageOrigin } from '@/lib/csp';

/** Ajoute à chaque page la politique de sécurité des contenus (CSP) avec un jeton à usage unique, transmis à Next pour ses propres scripts. */
export function middleware(req: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = buildCsp(nonce, { dev: process.env.NODE_ENV === 'development', storage: storageOrigin(process.env.STORAGE_ORIGIN) });
  const requestHeaders = new Headers(req.headers);
  requestHeaders.set('x-nonce', nonce);
  requestHeaders.set('Content-Security-Policy', csp);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  res.headers.set('Content-Security-Policy', csp);
  return res;
}

export const config = {
  matcher: [{ source: '/((?!_next/static|_next/image|favicon.ico|icons/|sw.js).*)', missing: [{ type: 'header', key: 'next-router-prefetch' }] }],
};
