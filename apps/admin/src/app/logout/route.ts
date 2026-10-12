import { NextRequest, NextResponse } from 'next/server';
import { API_URL } from '@/lib/api-url';
import { encodeFlash, FLASH_COOKIE, FLASH_MAX_AGE } from '@/lib/flash';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/session';

/** Ferme la session (côté API puis cookies). `?reason=reauth` : l'API a exigé une nouvelle authentification. */
export async function GET(req: NextRequest) {
  const refresh = req.cookies.get(REFRESH_COOKIE)?.value;
  if (refresh) {
    await fetch(`${API_URL}/auth/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken: refresh }),
      signal: AbortSignal.timeout(5000),
    }).catch(() => undefined); // meilleur effort : les cookies sont effacés dans tous les cas
  }
  const res = NextResponse.redirect(new URL('/login', req.url));
  res.cookies.delete(ACCESS_COOKIE);
  res.cookies.delete(REFRESH_COOKIE);
  if (req.nextUrl.searchParams.get('reason') === 'reauth') {
    res.cookies.set(FLASH_COOKIE, encodeFlash({ type: 'err', text: 'Votre session a expiré : reconnectez-vous.' }), { sameSite: 'strict', path: '/', maxAge: FLASH_MAX_AGE });
  }
  return res;
}
