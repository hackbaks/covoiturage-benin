import { PaymentsJobs } from './payments.jobs';

function build(enabled: boolean, failing = false) {
  const reply = () => (failing ? Promise.reject(new Error('panne')) : Promise.resolve({}));
  const settlement = { processRefunds: jest.fn(reply), processPayouts: jest.fn(reply), failStalePayments: jest.fn(reply) };
  const reconciliation = { reconcilePending: jest.fn(() => (failing ? Promise.reject(new Error('panne')) : Promise.resolve(new Set(['p-attente'])))), runDaily: jest.fn(reply) };
  const config = { get: () => enabled };
  return { settlement, reconciliation, jobs: new PaymentsJobs(settlement as never, reconciliation as never, config as never) };
}

describe('PaymentsJobs', () => {
  it('lance chaque traitement quand les tâches sont actives', async () => {
    const { jobs, settlement } = build(true);
    await jobs.refundsTick();
    await jobs.payoutsTick();
    await jobs.stalePaymentsTick();
    expect(settlement.processRefunds).toHaveBeenCalledTimes(1);
    expect(settlement.processPayouts).toHaveBeenCalledTimes(1);
    expect(settlement.failStalePayments).toHaveBeenCalledTimes(1);
  });

  it("interroge l'opérateur avant d'échouer un paiement en suspens, et épargne ceux qu'il dit en attente", async () => {
    const { jobs, settlement, reconciliation } = build(true);
    await jobs.stalePaymentsTick();
    expect(reconciliation.reconcilePending).toHaveBeenCalledTimes(1);
    expect(settlement.failStalePayments).toHaveBeenCalledWith(expect.any(Date), new Set(['p-attente']));
  });

  it("n'échoue aucun paiement si l'interrogation de l'opérateur tombe en panne", async () => {
    const { jobs, settlement } = build(true, true);
    await jobs.stalePaymentsTick();
    expect(settlement.failStalePayments).not.toHaveBeenCalled();
  });

  it('lance le rapprochement quotidien de la veille', async () => {
    const { jobs, reconciliation } = build(true);
    await jobs.dailyReconciliationTick();
    expect(reconciliation.runDaily).toHaveBeenCalledTimes(1);
  });

  it('ne fait rien quand JOBS_ENABLED est désactivé', async () => {
    const { jobs, settlement } = build(false);
    await jobs.refundsTick();
    await jobs.payoutsTick();
    await jobs.stalePaymentsTick();
    await jobs.dailyReconciliationTick();
    expect(settlement.processRefunds).not.toHaveBeenCalled();
    expect(settlement.processPayouts).not.toHaveBeenCalled();
    expect(settlement.failStalePayments).not.toHaveBeenCalled();
  });

  it('journalise une panne sans faire tomber la tâche périodique', async () => {
    const { jobs } = build(true, true);
    await expect(jobs.refundsTick()).resolves.toBeUndefined();
    await expect(jobs.payoutsTick()).resolves.toBeUndefined();
    await expect(jobs.stalePaymentsTick()).resolves.toBeUndefined();
  });
});
