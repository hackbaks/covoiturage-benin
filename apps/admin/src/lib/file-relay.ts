import { NextRequest, NextResponse } from 'next/server';
import { API_URL } from './api-url';
import { isSafeFileUrl, relayedContentType } from './file-proxy';
import { ACCESS_COOKIE } from './session';

/** Appelle l'API avec le jeton de la session (route handler : pas de redirection automatique). */
export async function apiFetchJson<T>(req: NextRequest, path: string): Promise<{ res: Response | null; data: T | null }> {
  const token = req.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return { res: null, data: null };
  const res = await fetch(`${API_URL}${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', signal: AbortSignal.timeout(15_000) }).catch(() => null);
  const data = res && res.ok ? ((await res.json().catch(() => null)) as T | null) : null;
  return { res, data };
}

/** Réponse d'erreur commune des relais : la raison est lisible, jamais de trace technique. */
export function relayError(req: NextRequest, res: Response | null, hadToken: boolean): NextResponse {
  if (!hadToken) return NextResponse.redirect(new URL('/login', req.url));
  if (!res) return NextResponse.json({ message: 'Serveur injoignable' }, { status: 503 });
  if (res.status === 403) return NextResponse.json({ message: "Vous n'avez pas accès à cette pièce." }, { status: 403 });
  if (res.status === 404) return NextResponse.json({ message: 'Pièce introuvable.' }, { status: 404 });
  return NextResponse.json({ message: "L'affichage a échoué." }, { status: res.status >= 400 ? res.status : 502 });
}

/** Télécharge le fichier au lien signé (côté serveur) et le relaie sans mise en cache, avec un type de contenu contrôlé. */
export async function relayFile(url: string | null | undefined): Promise<NextResponse> {
  if (!isSafeFileUrl(url)) return NextResponse.json({ message: 'Lien de fichier invalide.' }, { status: 502 });
  const upstream = await fetch(url, { cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!upstream || !upstream.ok || !upstream.body) return NextResponse.json({ message: 'Fichier indisponible.' }, { status: 502 });
  const { type, inline } = relayedContentType(upstream.headers.get('content-type'));
  return new NextResponse(upstream.body, {
    headers: {
      'Content-Type': type,
      'Content-Disposition': inline ? 'inline' : 'attachment',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
