import { NextRequest, NextResponse } from 'next/server';
import { API_URL } from '@/lib/api-url';
import { auditCsv, filterByTarget } from '@/lib/audit';
import { EP } from '@/lib/endpoints';
import type { AuditEntry } from '@/lib/finance';
import { ACCESS_COOKIE } from '@/lib/session';

/** Export CSV du journal d'audit (super-administrateur ; 200 entrées au plus par fichier). */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return NextResponse.redirect(new URL('/login', req.url));
  const sp = req.nextUrl.searchParams;
  const qs = new URLSearchParams({ take: '200' });
  const action = sp.get('action');
  if (action && action.length <= 60) qs.set('action', action);
  const actorId = sp.get('actorId');
  if (actorId && /^[0-9a-f-]{36}$/i.test(actorId)) qs.set('actorId', actorId);
  const before = sp.get('before');
  if (before && !Number.isNaN(Date.parse(before))) qs.set('before', before);

  const res = await fetch(`${API_URL}${EP.auditLogs}?${qs}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }).catch(() => null);
  if (!res) return NextResponse.json({ message: 'Serveur injoignable' }, { status: 503 });
  if (res.status === 403) {
    const body = await res.json().catch(() => null);
    if (body?.code === 'REAUTH_REQUIRED') return NextResponse.redirect(new URL('/logout?reason=reauth', req.url));
    return NextResponse.json({ message: "Vous n'avez pas accès à cet export." }, { status: 403 });
  }
  if (!res.ok) return NextResponse.json({ message: "L'export a échoué." }, { status: res.status });
  const entries = filterByTarget((await res.json()) as AuditEntry[], sp.get('target') ?? undefined);
  return new NextResponse(auditCsv(entries), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="journal-audit-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
