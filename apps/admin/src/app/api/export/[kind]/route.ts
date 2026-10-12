import { NextRequest, NextResponse } from 'next/server';
import { API_URL } from '@/lib/api-url';
import { ACCESS_COOKIE } from '@/lib/session';

const KINDS = new Set(['users', 'trips', 'bookings']);

/** Relais du téléchargement CSV : le jeton reste côté serveur, le navigateur ne reçoit que le fichier. */
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!KINDS.has(kind)) return NextResponse.json({ message: 'Export inconnu' }, { status: 404 });
  const token = req.cookies.get(ACCESS_COOKIE)?.value;
  if (!token) return NextResponse.redirect(new URL('/login', req.url));

  const res = await fetch(`${API_URL}/admin/export/${kind}.csv`, { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }).catch(() => null);
  if (!res) return NextResponse.json({ message: 'Serveur injoignable' }, { status: 503 });
  if (res.status === 403) {
    const body = await res.json().catch(() => null);
    if (body?.code === 'REAUTH_REQUIRED') return NextResponse.redirect(new URL('/logout?reason=reauth', req.url));
    return NextResponse.json({ message: "Vous n'avez pas accès à cet export." }, { status: 403 });
  }
  if (!res.ok) return NextResponse.json({ message: "L'export a échoué." }, { status: res.status });

  return new NextResponse(res.body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': res.headers.get('content-disposition') ?? `attachment; filename="${kind}.csv"`,
      'Cache-Control': 'no-store',
    },
  });
}
