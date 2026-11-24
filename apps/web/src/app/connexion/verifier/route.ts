import { NextRequest, NextResponse } from 'next/server';
import { verifyCode } from '@/lib/auth-flow';
import { clientIp } from '@/lib/client-ip';
import { ACCESS_COOKIE, ACCESS_MAX_AGE, REFRESH_COOKIE, REFRESH_MAX_AGE, cookieOptions } from '@/lib/session';

/** Vérifie le code reçu par SMS et ouvre la session : les jetons ne sortent jamais du serveur (cookies httpOnly). */
export async function POST(req: NextRequest) {
  const body: { phone?: unknown; code?: unknown } = await req.json().catch(() => ({}));
  const r = await verifyCode({ phone: body.phone, code: body.code, origin: req.headers.get('origin'), host: req.headers.get('host'), clientIp: clientIp(req.headers) });
  const res = r.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ message: r.message }, { status: r.status });
  res.headers.set('cache-control', 'no-store');
  if (r.ok) {
    res.cookies.set(ACCESS_COOKIE, r.tokens.accessToken, cookieOptions(ACCESS_MAX_AGE));
    res.cookies.set(REFRESH_COOKIE, r.tokens.refreshToken, cookieOptions(REFRESH_MAX_AGE));
  }
  return res;
}
