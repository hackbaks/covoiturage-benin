import { NextRequest, NextResponse } from 'next/server';
import { clientIp } from '@/lib/client-ip';
import { sendContact } from '@/lib/contact';

/** Réception du formulaire de contact du site : transmis à l'API (e-mail à l'exploitant). */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const r = await sendContact({ ...body, origin: req.headers.get('origin'), host: req.headers.get('host'), clientIp: clientIp(req.headers) } as never);
  const res = r.ok ? NextResponse.json({ ok: true }, { status: 202 }) : NextResponse.json({ message: r.message }, { status: r.status });
  res.headers.set('cache-control', 'no-store');
  return res;
}
