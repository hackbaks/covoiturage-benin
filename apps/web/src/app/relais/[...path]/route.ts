import { NextRequest, NextResponse } from 'next/server';
import { clientIp } from '@/lib/client-ip';
import { cookieNames, relay } from '@/lib/relay';
import { cookieOptions } from '@/lib/session';

/**
 * Relais vers l'API : le navigateur appelle `/relais/trips/123`, le serveur ajoute le jeton (cookie httpOnly).
 * Rien n'est mis en cache : ce sont des données personnelles.
 */
async function handle(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const out = await relay({
    method: req.method,
    path: path.join('/'),
    search: req.nextUrl.search,
    headers: {
      contentType: req.headers.get('content-type'),
      origin: req.headers.get('origin'),
      host: req.headers.get('host'),
      idempotencyKey: req.headers.get('idempotency-key'),
      accept: req.headers.get('accept'),
    },
    clientIp: clientIp(req.headers),
    body: hasBody ? await req.arrayBuffer() : null,
    cookies: { access: req.cookies.get(cookieNames.access)?.value, refresh: req.cookies.get(cookieNames.refresh)?.value },
  });

  const res = new NextResponse(out.body && out.body.byteLength > 0 ? out.body : null, { status: out.status });
  if (out.contentType) res.headers.set('content-type', out.contentType);
  res.headers.set('cache-control', 'no-store');
  if (out.tokens) {
    res.cookies.set(cookieNames.access, out.tokens.accessToken, cookieOptions(cookieNames.accessMaxAge));
    res.cookies.set(cookieNames.refresh, out.tokens.refreshToken, cookieOptions(cookieNames.refreshMaxAge));
  }
  if (out.clear) {
    res.cookies.set(cookieNames.access, '', cookieOptions(0));
    res.cookies.set(cookieNames.refresh, '', cookieOptions(0));
  }
  return res;
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE };
