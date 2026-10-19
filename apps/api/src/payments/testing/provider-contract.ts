import { randomUUID } from 'crypto';
import { PaymentProvider } from '../provider';

/** Numéros de test communs : le connecteur testé doit refuser `failingPhone` et accepter `goodPhone`. */
export interface ContractFixture {
  provider: () => PaymentProvider;
  goodPhone: string;
  failingPhone: string;
  /**
   * Optionnel : permet de rendre le prochain débit « en attente de validation du client » puis de lui donner une issue.
   * Le connecteur qui ne sait pas simuler l'attente omet ce champ : les cas d'attente sont alors sautés (et non réputés réussis).
   */
  pending?: {
    arm: () => void;
    settle: (idempotencyKey: string, outcome: 'SUCCESS' | 'FAILED') => void;
  };
}

/**
 * Suite de conformité que TOUT connecteur de paiement doit passer (stub, MTN, et ceux à venir : Moov, Orange, agrégateur).
 * Elle fixe le comportement attendu par `PaymentsService` et `SettlementService` : idempotence, échec définitif sans
 * débit, état retrouvable par `getStatus`, absence de trace pour une clé inconnue.
 */
export function describeProviderContract(name: string, fixture: ContractFixture) {
  describe(`Contrat PaymentProvider : ${name}`, () => {
    const charge = (key: string, phone = fixture.goodPhone, amountXof = 2000) =>
      fixture.provider().charge({ idempotencyKey: key, amountXof, method: 'MTN_MOMO', phone, reference: randomUUID() });

    it('un débit accepté renvoie une référence et un état retrouvable', async () => {
      const key = `c-${randomUUID()}`;
      const result = await charge(key);
      expect(result).toMatchObject({ ok: true });
      expect(result.ok && result.providerRef).toBeTruthy();
      expect(await fixture.provider().getStatus('charge', key)).toMatchObject({ state: 'SUCCESS' });
    });

    it('la même clé ne débite qu’une fois et renvoie la même référence', async () => {
      const key = `c-${randomUUID()}`;
      const first = await charge(key);
      const again = await charge(key);
      expect(first).toMatchObject({ ok: true });
      expect(again).toEqual(first);
    });

    it('un refus est définitif : pas de débit, motif lisible, état FAILED', async () => {
      const key = `c-${randomUUID()}`;
      const result = await charge(key, fixture.failingPhone);
      expect(result).toMatchObject({ ok: false });
      expect(!result.ok && result.pending).not.toBe(true);
      expect(!result.ok && result.reason.length).toBeGreaterThan(3);
      expect(await fixture.provider().getStatus('charge', key)).toMatchObject({ state: 'FAILED' });
    });

    it('une clé jamais utilisée est inconnue de l’opérateur (NOT_FOUND)', async () => {
      expect(await fixture.provider().getStatus('charge', `inconnue-${randomUUID()}`)).toEqual({ state: 'NOT_FOUND' });
    });

    it('un reversement accepté est idempotent', async () => {
      const key = `p-${randomUUID()}`;
      const request = { idempotencyKey: key, amountXof: 1800, phone: fixture.goodPhone, reference: randomUUID() };
      const first = await fixture.provider().payout(request);
      expect(first).toMatchObject({ ok: true });
      expect(await fixture.provider().payout(request)).toEqual(first);
      expect(await fixture.provider().getStatus('payout', key)).toMatchObject({ state: 'SUCCESS' });
    });

    it('un remboursement d’un débit réussi est accepté et idempotent', async () => {
      const chargeKey = `c-${randomUUID()}`;
      const debit = await charge(chargeKey);
      expect(debit).toMatchObject({ ok: true });
      const request = {
        idempotencyKey: `r-${randomUUID()}`, providerRef: debit.ok ? debit.providerRef : null, amountXof: 500, method: 'MTN_MOMO' as const,
        reference: randomUUID(), chargeIdempotencyKey: chargeKey,
      };
      const first = await fixture.provider().refund(request);
      expect(first).toMatchObject({ ok: true });
      expect(await fixture.provider().refund(request)).toEqual(first);
    });

    it('le connecteur porte un nom stable, utilisé dans les journaux et les routes de webhook', () => {
      expect(fixture.provider().name).toMatch(/^[a-z0-9_-]{3,32}$/i);
    });

    it('un montant nul ou négatif est refusé définitivement, sans trace de succès', async () => {
      for (const amount of [0, -500]) {
        const key = `c-${randomUUID()}`;
        const result = await charge(key, fixture.goodPhone, amount);
        expect(result.ok).toBe(false);
        expect(!result.ok && result.pending).not.toBe(true);
        expect(await fixture.provider().getStatus('charge', key)).not.toMatchObject({ state: 'SUCCESS' });
      }
    });

    it('un reversement vers un numéro refusé est un échec définitif retrouvable', async () => {
      const key = `p-${randomUUID()}`;
      const result = await fixture.provider().payout({ idempotencyKey: key, amountXof: 1800, phone: fixture.failingPhone, reference: randomUUID() });
      expect(result.ok).toBe(false);
      expect(!result.ok && result.pending).not.toBe(true);
      expect(await fixture.provider().getStatus('payout', key)).toMatchObject({ state: 'FAILED' });
    });

    it('un remboursement et un reversement jamais émis sont inconnus de l’opérateur', async () => {
      expect(await fixture.provider().getStatus('refund', `inconnue-${randomUUID()}`)).toEqual({ state: 'NOT_FOUND' });
      expect(await fixture.provider().getStatus('payout', `inconnue-${randomUUID()}`)).toEqual({ state: 'NOT_FOUND' });
    });

    it('un débit n’est pas confondu avec un reversement portant la même clé', async () => {
      const key = `x-${randomUUID()}`;
      await charge(key);
      expect(await fixture.provider().getStatus('payout', key)).toEqual({ state: 'NOT_FOUND' });
    });

    it('dix appels simultanés avec la même clé renvoient tous le même résultat (un seul débit)', async () => {
      const key = `c-${randomUUID()}`;
      const results = await Promise.all(Array.from({ length: 10 }, () => charge(key)));
      const refs = new Set(results.map((r) => (r.ok ? r.providerRef : 'KO')));
      expect(refs.size).toBe(1);
      expect(results.every((r) => r.ok)).toBe(true);
    });

    it('deux clés différentes sont deux opérations distinctes', async () => {
      const [a, b] = await Promise.all([charge(`c-${randomUUID()}`), charge(`c-${randomUUID()}`)]);
      expect(a.ok && b.ok && a.providerRef !== b.providerRef).toBe(true);
    });

    it('un webhook sans signature valide est refusé sans lever d’exception', () => {
      const verdict = fixture.provider().verifyWebhook({ headers: {}, rawBody: Buffer.from('{}'), query: {}, now: new Date() });
      expect(verdict.valid).toBe(false);
      expect(!verdict.valid && verdict.reason.length).toBeGreaterThan(3);
    });

    it('le relevé d’une journée est absent (null : import manuel) ou composé de lignes bien formées', async () => {
      const lines = await fixture.provider().listStatement(new Date());
      if (lines === null) return;
      for (const l of lines) {
        expect(['charge', 'refund', 'payout']).toContain(l.kind);
        expect(Number.isInteger(l.amountXof)).toBe(true);
        expect(l.providerRef).toBeTruthy();
        expect(['SUCCESS', 'FAILED', 'PENDING']).toContain(l.status);
      }
    });

    const itPending = fixture.pending ? it : it.skip;
    itPending('une validation client en attente n’est ni un échec ni un succès, et se règle sur la même clé', async () => {
      const key = `c-${randomUUID()}`;
      fixture.pending!.arm();
      const first = await charge(key);
      expect(first).toMatchObject({ ok: false, pending: true });
      expect(await fixture.provider().getStatus('charge', key)).toEqual({ state: 'PENDING' });
      expect(await charge(key)).toMatchObject({ ok: false, pending: true });
      fixture.pending!.settle(key, 'SUCCESS');
      expect(await fixture.provider().getStatus('charge', key)).toMatchObject({ state: 'SUCCESS' });
      expect(await charge(key)).toMatchObject({ ok: true });
    });

    itPending('un refus du client après attente devient un échec définitif', async () => {
      const key = `c-${randomUUID()}`;
      fixture.pending!.arm();
      await charge(key);
      fixture.pending!.settle(key, 'FAILED');
      expect(await fixture.provider().getStatus('charge', key)).toMatchObject({ state: 'FAILED' });
      expect(await charge(key)).toMatchObject({ ok: false });
    });
  });
}
