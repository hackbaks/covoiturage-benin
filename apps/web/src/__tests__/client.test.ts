import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, authCall, newIdempotencyKey, relayUrl } from '@/lib/client';
import { ApiError } from '@/lib/errors';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const call = (f: ReturnType<typeof vi.fn>) => ({ url: String(f.mock.calls[0][0]), init: f.mock.calls[0][1] as RequestInit });

afterEach(() => vi.unstubAllGlobals());

describe('Adresses du relais', () => {
  it('préfixe le chemin et ignore les paramètres vides', () => {
    expect(relayUrl('/trips/1')).toBe('/relais/trips/1');
    expect(relayUrl('search/trips', { seats: 2, q: 'Cotonou', empty: '', none: undefined, nul: null, ok: false })).toBe('/relais/search/trips?seats=2&q=Cotonou&ok=false');
  });

  it('génère des clés d’idempotence distinctes', () => {
    expect(newIdempotencyKey()).not.toBe(newIdempotencyKey());
  });
});

describe('Appels à l’API', () => {
  it('envoie le corps en JSON avec la clé d’idempotence et renvoie la réponse', async () => {
    const f = vi.fn().mockResolvedValue(json(201, { id: 'b1' }));
    const out = await api<{ id: string }>('bookings', { method: 'POST', body: { seats: 1 }, idempotencyKey: 'k1' }, f);
    expect(out).toEqual({ id: 'b1' });
    const { url, init } = call(f);
    expect(url).toBe('/relais/bookings');
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"seats":1}');
    expect(init.headers).toMatchObject({ 'Content-Type': 'application/json', 'Idempotency-Key': 'k1' });
    expect(init.credentials).toBe('same-origin');
  });

  it('n’envoie pas de Content-Type sans corps, et gère le 204', async () => {
    const f = vi.fn().mockResolvedValue(new Response(null, { status: 204 }));
    expect(await api('me/device-tokens/x', { method: 'DELETE' }, f)).toBeUndefined();
    expect(call(f).init.headers).not.toHaveProperty('Content-Type');
  });

  it('transforme une erreur de l’API en ApiError lisible', async () => {
    const f = vi.fn().mockResolvedValue(json(409, { message: 'Plus de place', reasons: ['Trajet complet'] }));
    await expect(api('bookings', { method: 'POST', body: {} }, f)).rejects.toMatchObject({ status: 409, message: 'Plus de place · Trajet complet' });
    const g = vi.fn().mockResolvedValue(json(403, { message: 'Forbidden' }));
    await expect(api('x', {}, g)).rejects.toMatchObject({ status: 403, message: "Vous n'avez pas le droit de faire cela." });
  });

  it('signale la panne réseau et le délai dépassé', async () => {
    await expect(api('x', {}, vi.fn().mockRejectedValue(new TypeError('fetch failed')))).rejects.toMatchObject({ status: 0, message: 'Pas de connexion. Vérifiez votre réseau et réessayez.' });
    const timeout = Object.assign(new Error('t'), { name: 'TimeoutError' });
    await expect(api('x', {}, vi.fn().mockRejectedValue(timeout))).rejects.toMatchObject({ status: 0, message: 'Le serveur met trop de temps à répondre. Réessayez.' });
  });

  it('laisse remonter une annulation voulue par l’écran', async () => {
    const ctl = new AbortController();
    ctl.abort();
    const abort = new DOMException('annulé', 'AbortError');
    await expect(api('x', { signal: ctl.signal }, vi.fn().mockRejectedValue(abort))).rejects.toBe(abort);
  });

  it('un 401 renvoie vers la connexion, en gardant la page d’origine', async () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { pathname: '/app/reservations', assign } });
    await expect(api('me', {}, vi.fn().mockResolvedValue(json(401, {})))).rejects.toBeInstanceOf(ApiError);
    expect(assign).toHaveBeenCalledWith('/app/connexion?retour=%2Fapp%2Freservations');
  });

  it('ne boucle pas sur la page de connexion', async () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { pathname: '/app/connexion', assign } });
    await expect(api('me', {}, vi.fn().mockResolvedValue(json(401, {})))).rejects.toBeInstanceOf(ApiError);
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('Routes de connexion', () => {
  it('appelle la route du site en POST, et un 401 est un code refusé (pas de redirection)', async () => {
    const assign = vi.fn();
    vi.stubGlobal('window', { location: { pathname: '/app/connexion/code', assign } });
    const f = vi.fn().mockResolvedValue(json(401, { message: 'Code incorrect' }));
    await expect(authCall('/connexion/verifier', { phone: '+2290197000000', code: '000000' }, f)).rejects.toMatchObject({ status: 401, message: 'Code incorrect' });
    expect(call(f).url).toBe('/connexion/verifier');
    expect(call(f).init.method).toBe('POST');
    expect(assign).not.toHaveBeenCalled();
  });
});

describe('Réponse en texte (export CSV)', () => {
  it('renvoie le texte brut quand la réponse est bonne, et lit l’erreur en JSON sinon', async () => {
    const csv = 'date;montant\n2026-11-14;5000';
    expect(await api<string>('transactions/export', { text: true }, vi.fn().mockResolvedValue(new Response(csv, { status: 200, headers: { 'content-type': 'text/csv' } })))).toBe(csv);
    await expect(api('transactions/export', { text: true }, vi.fn().mockResolvedValue(json(403, { message: 'Forbidden' })))).rejects.toMatchObject({ status: 403 });
  });
});
