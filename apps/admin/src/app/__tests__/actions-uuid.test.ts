import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.fn();
const finish = vi.fn(async (r: { error?: string | null }, _ok: string, to: string) => {
  throw Object.assign(new Error('redirect'), { to, error: r.error });
});
vi.mock('@/lib/api', () => ({ api: (...a: unknown[]) => api(...a), finish: (...a: unknown[]) => finish(...(a as [never, string, string])) }));

const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

const BAD_IDS = ['', 'abc', '../admin/roles', '1; DROP TABLE', 'ffffffff-ffff-ffff-ffff-fffffffffff', '00000000-0000-0000-0000-000000000000/x'];
const GOOD = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';

type Action = (f: FormData) => Promise<never>;

const CASES: [string, string, string, Record<string, string>][] = [
  ['abuse', 'resolveFlag', 'id', { status: 'DISMISSED' }],
  ['drivers', 'reviewDriver', 'id', { decision: 'VERIFIED' }],
  ['drivers', 'suspendDriver', 'id', { suspended: 'true', reason: 'x' }],
  ['emergencies', 'handleEmergency', 'id', {}],
  ['reports', 'resolveReport', 'id', { status: 'RESOLVED' }],
  ['reviews', 'moderateReview', 'id', { approve: 'true' }],
  ['roles', 'revokeRole', 'userId', {}],
  ['trips', 'cancelTrip', 'id', { reason: 'météo' }],
  ['users', 'suspendUser', 'id', { suspended: 'false' }],
];

const LOADERS: Record<string, () => Promise<unknown>> = {
  abuse: () => import('../(app)/abuse/actions'),
  drivers: () => import('../(app)/drivers/actions'),
  emergencies: () => import('../(app)/emergencies/actions'),
  reports: () => import('../(app)/reports/actions'),
  reviews: () => import('../(app)/reviews/actions'),
  roles: () => import('../(app)/roles/actions'),
  trips: () => import('../(app)/trips/actions'),
  users: () => import('../(app)/users/actions'),
};

async function load(dir: string): Promise<Record<string, Action>> {
  return (await LOADERS[dir]()) as Record<string, Action>;
}

describe('actions du back-office : identifiants validés avant tout appel API', () => {
  beforeEach(() => {
    api.mockReset();
    api.mockResolvedValue({ ok: true, status: 200, data: {}, error: null });
    finish.mockClear();
  });

  for (const [dir, fn, field, extra] of CASES) {
    it(`${dir}/${fn} refuse un identifiant qui n'est pas un UUID`, async () => {
      const mod = await load(dir);
      for (const bad of BAD_IDS) {
        await expect(mod[fn](form({ ...extra, [field]: bad }))).rejects.toMatchObject({ error: expect.stringMatching(/invalide/i) });
      }
      expect(api).not.toHaveBeenCalled();
    });

    it(`${dir}/${fn} accepte un UUID valide`, async () => {
      const mod = await load(dir);
      await expect(mod[fn](form({ ...extra, [field]: GOOD }))).rejects.toBeDefined();
      expect(api).toHaveBeenCalledTimes(1);
      expect(String(api.mock.calls[0][0])).toContain(GOOD);
    });
  }
});
