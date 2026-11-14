import { NextRequest, NextResponse } from 'next/server';
import { revokeSession } from '@/lib/auth-flow';
import { ACCESS_COOKIE, REFRESH_COOKIE, cookieOptions, isSameOrigin } from '@/lib/session';

/** Ferme la session : révocation côté API puis effacement des cookies. */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req.headers.get('origin'), req.headers.get('host'))) return NextResponse.json({ message: 'Requête refusée.' }, { status: 403 });
  await revokeSession(req.cookies.get(REFRESH_COOKIE)?.value);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ACCESS_COOKIE, '', cookieOptions(0));
  res.cookies.set(REFRESH_COOKIE, '', cookieOptions(0));
  res.headers.set('cache-control', 'no-store');
  return res;
}
