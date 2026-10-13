import { NextRequest, NextResponse } from 'next/server';
import { API_URL } from '@/lib/api-url';
import { EP } from '@/lib/endpoints';
import { isUuid } from '@/lib/file-proxy';
import { dayParam, LEDGER_TYPES, ledgerCsv, periodQuery, type FinanceAudit } from '@/lib/finance';
import { ACCESS_COOKIE } from '@/lib/session';

/** Export CSV du journal comptable (200 écritures au plus par fichier, l'API borne la page). Le jeton reste côté serveur. */
export async function GET(req: NextRequest) {
  const token = req.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return NextResponse.redirect(new URL('/login', req.url));

  const sp = req.nextUrl.searchParams;
  const type = (LEDGER_TYPES as readonly string[]).includes(sp.get('type') ?? '') ? sp.get('type')! : undefined;
  const paymentId = isUuid(sp.get('paymentId') ?? undefined) ? sp.get('paymentId')! : undefined;
  const userId = isUuid(sp.get('userId') ?? undefined) ? sp.get('userId')! : undefined;
  const range = periodQuery(dayParam(sp.get('from') ?? undefined), dayParam(sp.get('to') ?? undefined));

  const qs = new URLSearchParams({ take: '200' });
  for (const [k, v] of Object.entries({ type, paymentId, userId, ...range })) if (v) qs.set(k, v);
  const res = await fetch(`${API_URL}${EP.financeAudit}?${qs}`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }).catch(() => null);
  if (!res) return NextResponse.json({ message: 'Serveur injoignable' }, { status: 503 });
  if (res.status === 403) {
    const body = await res.json().catch(() => null);
    if (body?.code === 'REAUTH_REQUIRED') return NextResponse.redirect(new URL('/logout?reason=reauth', req.url));
    return NextResponse.json({ message: "Vous n'avez pas accès à cet export." }, { status: 403 });
  }
  if (!res.ok) return NextResponse.json({ message: "L'export a échoué." }, { status: res.status });

  const audit = (await res.json()) as FinanceAudit;
  return new NextResponse(ledgerCsv(audit.ledger), {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="journal-comptable-${new Date().toISOString().slice(0, 10)}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
