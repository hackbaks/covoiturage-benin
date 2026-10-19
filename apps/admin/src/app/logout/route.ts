import { NextRequest, NextResponse } from 'next/server';
import { API_URL } from '@/lib/api-url';
import { encodeFlash, FLASH_COOKIE, FLASH_MAX_AGE } from '@/lib/flash';
import { isSameOriginRequest } from '@/lib/same-origin';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/session';

const requestHost = (req: NextRequest) => req.headers.get('x-forwarded-host') ?? req.headers.get('host');

/** Ferme la session (côté API puis cookies). `?reason=reauth` : l'API a exigé une nouvelle authentification. */
async function endSession(req: NextRequest): Promise<NextResponse> {
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
  if (refresh) {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => undefined); // meilleur effort : les cookies sont effacés dans tous les cas
  }
  // 303 : après un POST, le navigateur doit suivre la redirection en GET.
  const res = NextResponse.redirect(new URL('/login', req.url), 303);
  res.cookies.delete(ACCESS_COOKIE);
  res.cookies.delete(REFRESH_COOKIE);
  if (req.nextUrl.searchParams.get('reason') === 'reauth') {
    res.cookies.set(FLASH_COOKIE, encodeFlash({ type: 'err', text: 'Votre session a expiré : reconnectez-vous.' }), { sameSite: 'strict', path: '/', maxAge: FLASH_MAX_AGE });
  }
  return res;
}

/** Déconnexion demandée par le bouton du menu (formulaire POST). Refusée si elle ne vient pas de notre interface. */
export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req.headers, requestHost(req))) return NextResponse.json({ message: 'Requête refusée.' }, { status: 403 });
  return endSession(req);
}

/**
 * Le GET ne déconnecte que depuis notre propre interface (redirections internes : session expirée, rôle retiré).
 * Une page tierce (`<img src="/logout">`, lien, iframe) est simplement renvoyée vers la connexion, sans effet.
 */
export async function GET(req: NextRequest) {
  if (!isSameOriginRequest(req.headers, requestHost(req))) return NextResponse.redirect(new URL('/login', req.url), 303);
  return endSession(req);
}
