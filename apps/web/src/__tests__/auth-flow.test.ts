import { describe, expect, it, vi } from 'vitest';
import { requestCode, revokeSession, verifyCode } from '@/lib/auth-flow';

const ok = { origin: 'https://app.exemple.bj', host: 'app.exemple.bj' };
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const sent = (f: ReturnType<typeof vi.fn>, i = 0) => JSON.parse((f.mock.calls[i][1] as RequestInit).body as string);

describe('Demande du code', () => {
  it('normalise le numéro avant de l’envoyer à l’API', async () => {
    const f = vi.fn().mockResolvedValue(json(200, { sent: true }));
    const r = await requestCode({ phone: '97 00 00 00', ...ok }, f);
    expect(r).toEqual({ ok: true, phone: '+2290197000000' });
    expect(sent(f)).toEqual({ phone: '+2290197000000' });
  });

  it('refuse un numéro invalide ou une autre origine sans appeler l’API', async () => {
    const f = vi.fn();
    expect(await requestCode({ phone: 'abc', ...ok }, f)).toMatchObject({ ok: false, status: 400 });
    expect(await requestCode({ phone: '97000000', origin: 'https://autre.example', host: 'app.exemple.bj' }, f)).toMatchObject({ ok: false, status: 403 });
    expect(f).not.toHaveBeenCalled();
  });

  it('traduit les erreurs de l’API et la panne réseau', async () => {
    expect(await requestCode({ phone: '97000000', ...ok }, vi.fn().mockResolvedValue(json(429, { message: 'ThrottlerException: Too Many Requests' })))).toEqual({ ok: false, status: 429, message: 'Trop de tentatives. Patientez un instant.' });
    expect(await requestCode({ phone: '97000000', ...ok }, vi.fn().mockRejectedValue(new Error('réseau')))).toMatchObject({ ok: false, status: 503 });
  });
});

describe('Vérification du code', () => {
  it('renvoie les jetons et signale le client web', async () => {
    const f = vi.fn().mockResolvedValue(json(200, { accessToken: 'A', refreshToken: 'R', expiresIn: '15m' }));
    const r = await verifyCode({ phone: '0197000000', code: '123 456', ...ok }, f);
    expect(r).toEqual({ ok: true, tokens: { accessToken: 'A', refreshToken: 'R' } });
    expect(sent(f)).toEqual({ phone: '+2290197000000', code: '123456', deviceInfo: 'web' });
  });

  it('exige un code à 6 chiffres', async () => {
    const f = vi.fn();
    for (const code of ['12345', 'abcdef', '', undefined]) expect(await verifyCode({ phone: '97000000', code, ...ok }, f)).toMatchObject({ ok: false, status: 400 });
    expect(f).not.toHaveBeenCalled();
  });

  it('relaie un code refusé et rejette une réponse sans jetons', async () => {
    expect(await verifyCode({ phone: '97000000', code: '000000', ...ok }, vi.fn().mockResolvedValue(json(401, { message: 'Code incorrect' })))).toEqual({ ok: false, status: 401, message: 'Code incorrect' });
    expect(await verifyCode({ phone: '97000000', code: '000000', ...ok }, vi.fn().mockResolvedValue(json(200, { foo: 1 })))).toMatchObject({ ok: false, status: 502 });
  });
});

describe('Déconnexion', () => {
  it('révoque le jeton de rafraîchissement, et ne fait rien sans jeton', async () => {
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    await revokeSession('R1', f);
    expect(sent(f)).toEqual({ refreshToken: 'R1' });
    await revokeSession(undefined, f);
    expect(f).toHaveBeenCalledTimes(1);
  });

  it('ne lève pas d’erreur si l’API est injoignable', async () => {
    await expect(revokeSession('R1', vi.fn().mockRejectedValue(new Error('x')))).resolves.toBeUndefined();
  });

  it('transmet l’adresse IP du visiteur à l’API pour l’envoi et la vérification du code', async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true, accessToken: 'a.b.c', refreshToken: 'r.s' }), { status: 201 }));
    await requestCode({ phone: '97 00 00 00', ...ok, clientIp: '41.138.0.7' }, f);
    await verifyCode({ phone: '97 00 00 00', code: '123456', ...ok, clientIp: '41.138.0.7' }, f);
    for (const call of f.mock.calls) expect((call[1] as RequestInit).headers).toMatchObject({ 'X-Forwarded-For': '41.138.0.7' });
  });
});
