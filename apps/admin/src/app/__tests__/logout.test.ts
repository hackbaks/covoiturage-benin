import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isSameOriginRequest } from '@/lib/same-origin';
import { GET, POST } from '../logout/route';

const req = (method: 'GET' | 'POST', headers: Record<string, string> = {}, path = '/logout') =>
  new NextRequest(`http://admin.test${path}`, { method, headers: { host: 'admin.test', cookie: 'cb_access=a; cb_refresh=r', ...headers } });

afterEach(() => vi.unstubAllGlobals());

describe('isSameOriginRequest', () => {
  const h = (o: Record<string, string>) => new Headers(o);
  it('accepte same-origin et none, refuse cross-site et same-site', () => {
    expect(isSameOriginRequest(h({ 'sec-fetch-site': 'same-origin' }), 'a.test')).toBe(true);
    expect(isSameOriginRequest(h({ 'sec-fetch-site': 'none' }), 'a.test')).toBe(true);
    expect(isSameOriginRequest(h({ 'sec-fetch-site': 'cross-site' }), 'a.test')).toBe(false);
    expect(isSameOriginRequest(h({ 'sec-fetch-site': 'same-site' }), 'a.test')).toBe(false);
  });
  it('se rabat sur Origin sans Sec-Fetch-Site', () => {
    expect(isSameOriginRequest(h({ origin: 'https://a.test' }), 'a.test')).toBe(true);
    expect(isSameOriginRequest(h({ origin: 'https://evil.test' }), 'a.test')).toBe(false);
    expect(isSameOriginRequest(h({ origin: 'pas une url' }), 'a.test')).toBe(false);
    expect(isSameOriginRequest(h({}), 'a.test')).toBe(true);
  });
});

describe('/logout', () => {
  it('POST same-origin : appelle l’API, efface les cookies, redirige en 303 vers /login', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}'));
    vi.stubGlobal('fetch', fetchMock);
    const res = await POST(req('POST', { 'sec-fetch-site': 'same-origin' }));
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('http://admin.test/login');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.headers.get('set-cookie')).toMatch(/cb_access=;/);
  });

  it('POST cross-site : 403, rien n’est effacé', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await POST(req('POST', { 'sec-fetch-site': 'cross-site' }));
    expect(res.status).toBe(403);
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('GET tiers (<img src="/logout">) : redirection sans effet', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const res = await GET(req('GET', { 'sec-fetch-site': 'cross-site' }));
    expect(res.headers.get('location')).toBe('http://admin.test/login');
    expect(res.headers.get('set-cookie')).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('GET interne (session expirée) : ferme toujours la session', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
    const res = await GET(req('GET', { 'sec-fetch-site': 'same-origin' }, '/logout?reason=reauth'));
    expect(res.headers.get('set-cookie')).toMatch(/cb_access=;/);
  });
});
