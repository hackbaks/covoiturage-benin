import { ConflictException, NotFoundException } from '@nestjs/common';
import { AdminRefundRetryService } from './admin-refund-retry.service';

const TRIP = '11111111-1111-4111-8111-111111111111';

function build(trip: { id: string; cancelReason: string | null } | null, requeue = { requeued: 2, alreadyDone: 1, paymentIds: ['p1', 'p2'] }) {
  const prisma: any = { trip: { findUnique: jest.fn().mockResolvedValue(trip) } };
  const settlement: any = {
    requeueFailedRefunds: jest.fn().mockResolvedValue(requeue),
    processRefunds: jest.fn().mockResolvedValue({ done: 2, failed: 0 }),
  };
  const audit: any = { record: jest.fn().mockResolvedValue({}) };
  return { service: new AdminRefundRetryService(prisma, settlement, audit), settlement, audit };
}

describe('AdminRefundRetryService', () => {
  it('trajet inconnu : 404, rien n’est touché ni tracé', async () => {
    const { service, settlement, audit } = build(null);
    await expect(service.retry('a1', TRIP)).rejects.toBeInstanceOf(NotFoundException);
    expect(settlement.requeueFailedRefunds).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it.each([null, 'DRIVER', 'ADMIN'])('trajet non annulé par suspension (cause %s) : 409', async (cause) => {
    const { service, settlement, audit } = build({ id: TRIP, cancelReason: cause });
    await expect(service.retry('a1', TRIP)).rejects.toBeInstanceOf(ConflictException);
    expect(settlement.requeueFailedRefunds).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it.each(['DRIVER_SUSPENDED', 'DOCUMENT_EXPIRED'])('cause %s : remet en file, traite les paiements concernés, trace, renvoie le bilan', async (cause) => {
    const { service, settlement, audit } = build({ id: TRIP, cancelReason: cause });
    expect(await service.retry('a1', TRIP)).toEqual({ requeued: 2, alreadyDone: 1 });
    expect(settlement.processRefunds).toHaveBeenCalledWith(expect.any(Date), 25, { paymentIds: ['p1', 'p2'] });
    expect(audit.record).toHaveBeenCalledWith('a1', 'TRIP_REFUNDS_RETRIED', { type: 'Trip', id: TRIP }, { requeued: 2, alreadyDone: 1, processed: { done: 2, failed: 0 } });
  });

  it('rien à reprendre : aucun traitement lancé, mais l’action est tracée', async () => {
    const { service, settlement, audit } = build({ id: TRIP, cancelReason: 'DRIVER_SUSPENDED' }, { requeued: 0, alreadyDone: 3, paymentIds: [] });
    expect(await service.retry('a1', TRIP)).toEqual({ requeued: 0, alreadyDone: 3 });
    expect(settlement.processRefunds).not.toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledTimes(1);
  });

  it('une panne du traitement immédiat ne perd pas la remise en file (la tâche planifiée reprendra)', async () => {
    const { service, settlement } = build({ id: TRIP, cancelReason: 'DRIVER_SUSPENDED' });
    settlement.processRefunds.mockRejectedValue(new Error('boom'));
    expect(await service.retry('a1', TRIP)).toEqual({ requeued: 2, alreadyDone: 1 });
  });
});
