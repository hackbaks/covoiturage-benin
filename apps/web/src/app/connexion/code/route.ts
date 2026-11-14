import { NextRequest, NextResponse } from 'next/server';
import { requestCode } from '@/lib/auth-flow';

/** Demande d'un code de connexion par SMS. */
export async function POST(req: NextRequest) {
  const body: { phone?: unknown } = await req.json().catch(() => ({}));
  const r = await requestCode({ phone: body.phone, origin: req.headers.get('origin'), host: req.headers.get('host') });
  const res = r.ok ? NextResponse.json({ phone: r.phone }) : NextResponse.json({ message: r.message }, { status: r.status });
  res.headers.set('cache-control', 'no-store');
  return res;
}
