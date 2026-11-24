import { describe, expect, it, vi } from 'vitest';
import { isAllowedPath, relay, type RelayInput } from '@/lib/relay';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const base = (over: Partial<RelayInput> = {}): RelayInput => ({
  method: 'GET',
  path: 'trips/1',
  search: '?a=1',
  headers: { contentType: null, origin: null, host: 'app.exemple.bj', idempotencyKey: null, accept: null },
  body: null,
  cookies: { access: 'a.b.A1', refresh: 'R1' },
  ...over,
});
const urls = (f: ReturnType<typeof vi.fn>) => f.mock.calls.map((c) => String(c[0]));

describe('Relais vers l’API', () => {
  it('refuse les routes d’administration, d’authentification et les chemins détournés', () => {
    for (const p of ['admin/users', 'auth/refresh', 'docs', 'health/live', '../x', 'a//b', '']) expect(isAllowedPath(p)).toBe(false);
    expect(isAllowedPath('trips/1')).toBe(true);
  });

  it('répond 404 pour une route interdite, 401 sans session, 403 pour une écriture d’une autre origine', async () => {
    const f = vi.fn();
    expect((await relay(base({ path: 'admin/users' }), f)).status).toBe(404);
    expect((await relay(base({ cookies: {} }), f)).status).toBe(401);
    expect((await relay(base({ method: 'POST', headers: { ...base().headers, origin: 'https://autre.example' } }), f)).status).toBe(403);
    expect(f).not.toHaveBeenCalled();
  });

  it('ignore un jeton d’accès corrompu : il est renouvelé avec le jeton de rafraîchissement, jamais envoyé à l’API', async () => {
    const f = vi.fn().mockResolvedValueOnce(json(200, { accessToken: 'a.b.A2', refreshToken: 'R2' })).mockResolvedValueOnce(json(200, {}));
    const out = await relay(base({ cookies: { access: 'corrompu', refresh: 'R1' } }), f);
    expect(out.status).toBe(200);
    expect(urls(f)[0]).toContain('/auth/refresh');
    expect((f.mock.calls[1][1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer a.b.A2' });
  });

  it('termine la session (cookies effacés) quand le jeton d’accès est corrompu et que le refus du rafraîchissement est définitif', async () => {
    const f = vi.fn().mockResolvedValueOnce(json(400, {}));
    const out = await relay(base({ cookies: { access: 'corrompu', refresh: 'aussi-corrompu' } }), f);
    expect(out).toMatchObject({ status: 401, clear: true });
  });

  it('transmet le jeton du cookie, la clé d’idempotence et le corps', async () => {
    const f = vi.fn().mockResolvedValue(json(201, { id: 'b1' }));
    const body = new TextEncoder().encode('{"seats":1}').buffer as ArrayBuffer;
    const out = await relay(base({ method: 'POST', path: 'bookings', search: '', body, headers: { contentType: 'application/json', origin: 'https://app.exemple.bj', host: 'app.exemple.bj', idempotencyKey: 'k1', accept: null } }), f);
    expect(out.status).toBe(201);
    const init = f.mock.calls[0][1] as RequestInit;
    expect(init.headers).toMatchObject({ Authorization: 'Bearer a.b.A1', 'Idempotency-Key': 'k1', 'Content-Type': 'application/json' });
    expect(init.body).toBe(body);
    expect(out.tokens).toBeUndefined();
  });

  it('renouvelle le jeton après un 401 puis rejoue la requête, et renvoie les nouveaux jetons', async () => {
    const f = vi
      .fn()
      .mockResolvedValueOnce(json(401, {}))
      .mockResolvedValueOnce(json(200, { accessToken: 'a.b.A2', refreshToken: 'R2' }))
      .mockResolvedValueOnce(json(200, { ok: true }));
    const out = await relay(base(), f);
    expect(out.status).toBe(200);
    expect(out.tokens).toEqual({ accessToken: 'a.b.A2', refreshToken: 'R2' });
    expect(urls(f)[1]).toMatch(/\/auth\/refresh$/);
    expect((f.mock.calls[2][1] as RequestInit).headers).toMatchObject({ Authorization: 'Bearer a.b.A2' });
  });

  it('renouvelle d’abord si le jeton d’accès a expiré (cookie absent)', async () => {
    const f = vi.fn().mockResolvedValueOnce(json(200, { accessToken: 'a.b.A2', refreshToken: 'R2' })).mockResolvedValueOnce(json(200, {}));
    const out = await relay(base({ cookies: { refresh: 'R1' } }), f);
    expect(out.status).toBe(200);
    expect(urls(f)[0]).toMatch(/\/auth\/refresh$/);
    expect(out.tokens?.accessToken).toBe('a.b.A2');
  });

  it('termine la session si le jeton de rafraîchissement est refusé', async () => {
    const f = vi.fn().mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(401, {}));
    const out = await relay(base(), f);
    expect(out).toMatchObject({ status: 401, clear: true });
  });

  it('ne déconnecte pas l’utilisateur quand le serveur est en panne', async () => {
    const f = vi.fn().mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(500, {}));
    const out = await relay(base(), f);
    expect(out.clear).toBeUndefined();
    expect(out.tokens).toBeUndefined();
    const g = vi.fn().mockRejectedValue(new Error('réseau'));
    expect((await relay(base({ cookies: { refresh: 'R1' } }), g)).status).toBe(503);
  });
});

describe('Relais : API injoignable ou trop lente en plein appel', () => {
  it('renvoie 502 (connexion coupée) au lieu de lever une exception', async () => {
    const out = await relay(base(), vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    expect(out).toMatchObject({ status: 502, body: null });
    expect(out.clear).toBeUndefined(); // une panne ne déconnecte pas
  });

  it('renvoie 504 quand le délai est dépassé', async () => {
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' });
    expect((await relay(base(), vi.fn().mockRejectedValue(timeout))).status).toBe(504);
  });

  it('une écriture coupée garde les jetons renouvelés pour ne pas perdre la session', async () => {
    const f = vi.fn().mockResolvedValueOnce(json(200, { accessToken: 'a.b.A2', refreshToken: 'R2' })).mockRejectedValueOnce(new TypeError('fetch failed'));
    const out = await relay(base({ cookies: { refresh: 'R1' } }), f);
    expect(out.status).toBe(502);
    expect(out.tokens).toEqual({ accessToken: 'a.b.A2', refreshToken: 'R2' });
  });

  it('une coupure après un 401 puis un renouvellement réussi donne aussi 502', async () => {
    const f = vi.fn().mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(200, { accessToken: 'a.b.A2', refreshToken: 'R2' })).mockRejectedValueOnce(new TypeError('x'));
    const out = await relay(base(), f);
    expect(out.status).toBe(502);
    expect(out.tokens?.accessToken).toBe('a.b.A2');
  });
});

describe('Relais : adresse IP du visiteur transmise à l’API (limites de débit par visiteur, OWASP A07)', () => {
  it('ajoute X-Forwarded-For à l’appel et au rafraîchissement, jamais une valeur absente', async () => {
    const f = vi.fn().mockResolvedValueOnce(json(401, {})).mockResolvedValueOnce(json(200, { accessToken: 'a.b.A2', refreshToken: 'R2' })).mockResolvedValueOnce(json(200, {}));
    await relay(base({ clientIp: '41.138.0.7' }), f);
    for (const call of f.mock.calls) expect((call[1] as RequestInit).headers).toMatchObject({ 'X-Forwarded-For': '41.138.0.7' });
    const g = vi.fn().mockResolvedValueOnce(json(200, {}));
    await relay(base(), g);
    expect((g.mock.calls[0][1] as RequestInit).headers).not.toHaveProperty('X-Forwarded-For');
  });
});
