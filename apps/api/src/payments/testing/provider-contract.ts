import { randomUUID } from 'crypto';
import { PaymentProvider } from '../provider';

/** Numéros de test communs : le connecteur testé doit refuser `failingPhone` et accepter `goodPhone`. */
export interface ContractFixture {
  provider: () => PaymentProvider;
  goodPhone: string;
  failingPhone: string;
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
  });
}
