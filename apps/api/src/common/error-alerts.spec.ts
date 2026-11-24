import { ErrorAlerts, sanitizeForAlert } from './error-alerts';

const err = (m = 'boom') => Object.assign(new Error(m), { name: 'TypeError' });

describe('sanitizeForAlert', () => {
  it('efface numéros et e-mails, borne la longueur', () => {
    const t = sanitizeForAlert('échec pour +22901000002 et awa@exemple.bj code 123456');
    expect(t).not.toMatch(/22901000002|awa@exemple|123456/);
    expect(sanitizeForAlert('x'.repeat(500)).length).toBe(200);
  });
});

describe('ErrorAlerts', () => {
  it('est inactif sans URL', () => {
    const f = jest.fn();
    const a = new ErrorAlerts(undefined, f as never);
    expect(a.report({ status: 500, method: 'GET', route: '/x', error: err() })).toBe(false);
    expect(f).not.toHaveBeenCalled();
  });

  it('envoie le message sans donnée personnelle, route modèle et nom de l’erreur', () => {
    const f = jest.fn().mockResolvedValue({ ok: true });
    new ErrorAlerts('https://hooks.test/x', f as never).report({ status: 500, method: 'POST', route: '/api/v1/bookings/:id/accept', error: err('échec +22901000002') });
    const [url, init] = f.mock.calls[0];
    expect(url).toBe('https://hooks.test/x');
    const body = JSON.parse(init.body);
    expect(body.text).toContain('POST /api/v1/bookings/:id/accept');
    expect(body.text).toContain('TypeError');
    expect(body.text).not.toMatch(/22901000002/);
    expect(body.content).toBe(body.text);
  });

  it('limite : une même erreur toutes les 5 minutes, 20 par heure', () => {
    let t = 0;
    const f = jest.fn().mockResolvedValue({ ok: true });
    const a = new ErrorAlerts('https://hooks.test/x', f as never, () => t);
    expect(a.report({ status: 500, method: 'GET', route: '/a', error: err() })).toBe(true);
    expect(a.report({ status: 500, method: 'GET', route: '/a', error: err() })).toBe(false);
    t += 301_000;
    expect(a.report({ status: 500, method: 'GET', route: '/a', error: err() })).toBe(true);
    for (let i = 0; i < 40; i++) a.report({ status: 500, method: 'GET', route: `/r${i}`, error: err() });
    expect(f.mock.calls.length).toBeLessThanOrEqual(20);
  });

  it('un webhook en panne ne lève jamais d’exception', async () => {
    const f = jest.fn().mockRejectedValue(new Error('réseau coupé'));
    const a = new ErrorAlerts('https://hooks.test/x', f as never);
    expect(() => a.report({ status: 500, method: 'GET', route: '/a', error: err() })).not.toThrow();
    await new Promise((r) => setTimeout(r, 5));
  });
});
