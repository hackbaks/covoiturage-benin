import { createPaymentProvider } from './provider.factory';
import { StubPaymentProvider } from './stub.provider';

const charge = (over: Record<string, unknown> = {}) => ({
  idempotencyKey: 'k-1', amountXof: 1800, method: 'MTN_MOMO' as const, phone: '+22997001234', reference: 'p1', ...over,
});

describe('StubPaymentProvider', () => {
  it('accepte un numéro ordinaire et refuse un numéro finissant par 0000', async () => {
    const p = new StubPaymentProvider();
    expect(await p.charge(charge())).toMatchObject({ ok: true });
    expect(await p.charge(charge({ idempotencyKey: 'k-2', phone: '+22997000000' }))).toEqual({ ok: false, reason: 'Solde insuffisant ou numéro refusé' });
  });

  it('est idempotent : une même clé ne débite qu’une fois et renvoie le même résultat', async () => {
    const p = new StubPaymentProvider();
    const [a, b, c] = await Promise.all([p.charge(charge()), p.charge(charge()), p.charge(charge())]);
    expect(b).toEqual(a);
    expect(c).toEqual(a);
    expect(p.executed.charge).toBe(1);
    await p.charge(charge({ idempotencyKey: 'k-9' }));
    expect(p.executed.charge).toBe(2);
  });

  it('refuse un montant nul ou négatif', async () => {
    const p = new StubPaymentProvider();
    expect(await p.charge(charge({ amountXof: 0 }))).toMatchObject({ ok: false });
    expect(p.executed.charge).toBe(0);
  });

  it('rembourse et reverse de façon idempotente, et refuse un reversement vers un numéro refusé', async () => {
    const p = new StubPaymentProvider();
    const refund = { idempotencyKey: 'r-1', providerRef: 'x', amountXof: 500, method: 'MTN_MOMO' as const, reference: 'p1' };
    expect(await p.refund(refund)).toMatchObject({ ok: true });
    await p.refund(refund);
    expect(p.executed.refund).toBe(1);
    const payout = { idempotencyKey: 'o-1', amountXof: 900, phone: '+22997001234', reference: 'p1' };
    expect(await p.payout(payout)).toMatchObject({ ok: true });
    await p.payout(payout);
    expect(p.executed.payout).toBe(1);
    expect(await p.payout({ ...payout, idempotencyKey: 'o-2', phone: '+22990000000' })).toMatchObject({ ok: false });
  });

  it('simule une panne passagère sans mémoriser l’échec : la reprise avec la même clé réussit', async () => {
    const p = new StubPaymentProvider();
    p.failures.refund = 1;
    const refund = { idempotencyKey: 'r-2', providerRef: null, amountXof: 500, method: 'MOOV_MONEY' as const, reference: 'p2' };
    expect(await p.refund(refund)).toMatchObject({ ok: false });
    expect(await p.refund(refund)).toMatchObject({ ok: true });
  });
});

describe('createPaymentProvider', () => {
  it('fournit le stub', () => {
    expect(createPaymentProvider('stub').name).toBe('stub');
  });
  it('refuse un connecteur réel absent plutôt que de simuler', () => {
    for (const kind of ['mtn', 'moov', 'orange'] as const) expect(() => createPaymentProvider(kind)).toThrow('pas encore implémenté');
  });
});
