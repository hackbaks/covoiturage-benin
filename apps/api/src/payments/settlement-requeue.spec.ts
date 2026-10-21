import { SettlementService } from './settlement.service';

function build(failed: { id: string; paymentId: string }[], done = 0) {
  const prisma: any = {
    refund: {
      findMany: jest.fn().mockResolvedValue(failed),
      updateMany: jest.fn().mockResolvedValue({ count: failed.length }),
      count: jest.fn().mockResolvedValue(done),
    },
  };
  return { service: new SettlementService(prisma, {} as never, {} as never), prisma };
}

describe('SettlementService.requeueFailedRefunds', () => {
  const where = { reason: 'X' };

  it('ne sélectionne et ne met à jour que des remboursements FAILED, jamais DONE', async () => {
    const { service, prisma } = build([{ id: 'r1', paymentId: 'p1' }, { id: 'r2', paymentId: 'p1' }], 4);
    expect(await service.requeueFailedRefunds(where)).toEqual({ requeued: 2, alreadyDone: 4, paymentIds: ['p1'] });
    expect(prisma.refund.findMany.mock.calls[0][0].where).toEqual({ AND: [where, { status: 'FAILED' }] });
    expect(prisma.refund.updateMany).toHaveBeenCalledWith({ where: { id: { in: ['r1', 'r2'] }, status: 'FAILED' }, data: { attempts: 0, lockedUntil: null } });
    expect(prisma.refund.count.mock.calls[0][0].where).toEqual({ AND: [where, { status: 'DONE' }] });
  });

  it('rien en échec : aucune écriture', async () => {
    const { service, prisma } = build([], 1);
    expect(await service.requeueFailedRefunds(where)).toEqual({ requeued: 0, alreadyDone: 1, paymentIds: [] });
    expect(prisma.refund.updateMany).not.toHaveBeenCalled();
  });
});
