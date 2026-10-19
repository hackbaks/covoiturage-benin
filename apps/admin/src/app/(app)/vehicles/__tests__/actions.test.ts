import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.fn();
const finish = vi.fn(async () => undefined as never);
vi.mock('@/lib/api', () => ({ api: (...a: unknown[]) => api(...a), finish: (...a: unknown[]) => finish(...(a as [])) }));

import { approveVehicle, rejectVehicle } from '../actions';

const ID = '123e4567-e89b-42d3-a456-426614174000';
const form = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};

describe('actions de vérification des véhicules', () => {
  beforeEach(() => {
    api.mockReset().mockResolvedValue({ ok: true, status: 200, data: {}, error: null });
    finish.mockClear();
  });

  it('approuve par POST /vehicles/:id/verify', async () => {
    await approveVehicle(form({ id: ID }));
    expect(api).toHaveBeenCalledWith(`/vehicles/${ID}/verify`, { method: 'POST', body: { decision: 'approve' } });
  });

  it('refuse un identifiant invalide sans appeler l’API', async () => {
    await approveVehicle(form({ id: 'x' }));
    await rejectVehicle(form({ id: '../x', reason: 'Photo floue' }));
    expect(api).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledTimes(2);
  });

  it('un refus exige un motif et le transmet rogné', async () => {
    await rejectVehicle(form({ id: ID, reason: ' ' }));
    expect(api).not.toHaveBeenCalled();
    await rejectVehicle(form({ id: ID, reason: '  Plaque illisible ' }));
    expect(api).toHaveBeenCalledWith(`/vehicles/${ID}/verify`, { method: 'POST', body: { decision: 'reject', reason: 'Plaque illisible' } });
  });
});
