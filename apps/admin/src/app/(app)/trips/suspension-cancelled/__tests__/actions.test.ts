import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.fn();
const finish = vi.fn(async (result: { ok: boolean; error?: string | null }, okText: string, to: string) => ({ result, okText, to }));
vi.mock('@/lib/api', () => ({ api: (...a: unknown[]) => api(...a), finish: (...a: unknown[]) => (finish as (...x: unknown[]) => unknown)(...a) }));

import { retryRefunds } from '../actions';

const ID = '11111111-1111-4111-8111-111111111111';
const form = (o: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) f.set(k, v); return f; };

describe('action serveur retryRefunds', () => {
  beforeEach(() => { api.mockReset(); finish.mockClear(); });

  it('appelle la route de reprise en POST sans corps et annonce le nombre remis en file', async () => {
    api.mockResolvedValue({ ok: true, status: 200, data: { requeued: 2, alreadyDone: 1 }, error: null });
    await retryRefunds(form({ id: ID, back: '/trips/suspension-cancelled?outcome=failed' }));
    expect(api).toHaveBeenCalledWith(`/admin/trips/${ID}/refunds/retry`, { method: 'POST' });
    expect(finish.mock.calls[0][1]).toBe('2 remboursements remis en file.');
    expect(finish.mock.calls[0][2]).toBe('/trips/suspension-cancelled?outcome=failed');
  });

  it('erreur de l’API (403, 409, 404, panne) : message d’erreur transmis, retour à la liste', async () => {
    api.mockResolvedValue({ ok: false, status: 409, data: null, error: 'Ce trajet n’a pas été annulé par une suspension.' });
    await retryRefunds(form({ id: ID }));
    expect(finish.mock.calls[0][0]).toMatchObject({ ok: false, error: 'Ce trajet n’a pas été annulé par une suspension.' });
    expect(finish.mock.calls[0][2]).toBe('/trips/suspension-cancelled');
  });

  it('identifiant invalide : aucun appel, erreur affichée', async () => {
    await retryRefunds(form({ id: '../x' }));
    expect(api).not.toHaveBeenCalled();
    expect(finish.mock.calls[0][0]).toMatchObject({ ok: false, error: 'Trajet invalide.' });
  });

  it('réponse hors contrat : traitée comme une erreur, pas comme un succès', async () => {
    api.mockResolvedValue({ ok: true, status: 200, data: { foo: 1 }, error: null });
    await retryRefunds(form({ id: ID }));
    expect(finish.mock.calls[0][0]).toMatchObject({ ok: false });
  });

  it('une destination de retour étrangère est ignorée', async () => {
    api.mockResolvedValue({ ok: true, status: 200, data: { requeued: 0, alreadyDone: 0 }, error: null });
    await retryRefunds(form({ id: ID, back: 'https://evil.example' }));
    expect(finish.mock.calls[0][2]).toBe('/trips/suspension-cancelled');
    expect(finish.mock.calls[0][1]).toBe('Aucun remboursement à reprendre.');
  });
});
