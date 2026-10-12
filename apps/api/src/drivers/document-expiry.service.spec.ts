import { DocumentExpiryService } from './document-expiry.service';

function build(expired: { driverId: string }[]) {
  const prisma: any = {
    driverDocument: { findMany: jest.fn().mockResolvedValue(expired) },
    driver: { updateMany: jest.fn().mockReturnValue('driver-op') },
    auditLog: { createMany: jest.fn().mockReturnValue('audit-op') },
    notification: { createMany: jest.fn().mockReturnValue('notif-op') },
    $transaction: jest.fn().mockResolvedValue([]),
  };
  const config: any = { get: () => 30 };
  return { service: new DocumentExpiryService(prisma, config), prisma };
}

describe('DocumentExpiryService.suspendExpired', () => {
  it('ne fait rien sans pièce expirée', async () => {
    const { service, prisma } = build([]);
    expect(await service.suspendExpired()).toBe(0);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('suspend les conducteurs concernés, journalise et notifie dans une seule transaction', async () => {
    const { service, prisma } = build([{ driverId: 'u1' }, { driverId: 'u2' }]);
    expect(await service.suspendExpired(new Date('2026-10-12T03:00:00Z'))).toBe(2);
    expect(prisma.driver.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: { in: ['u1', 'u2'] } } }),
    );
    expect(prisma.$transaction).toHaveBeenCalledWith(['driver-op', 'audit-op', 'notif-op']);
  });
});

describe('DocumentExpiryService.warnExpiringSoon', () => {
  it('crée des notifications dédupliquées par pièce', async () => {
    const { service, prisma } = build([]);
    prisma.driverDocument.findMany.mockResolvedValue([
      { id: 'd1', type: 'ID_CARD', expiresAt: new Date('2026-10-20'), driverId: 'u1' },
    ]);
    prisma.notification.createMany.mockResolvedValue({ count: 1 });
    expect(await service.warnExpiringSoon(new Date('2026-10-12'))).toBe(1);
    const arg = prisma.notification.createMany.mock.calls[0][0];
    expect(arg.skipDuplicates).toBe(true);
    expect(arg.data[0].dedupeKey).toBe('doc-expiring:d1');
  });
});
