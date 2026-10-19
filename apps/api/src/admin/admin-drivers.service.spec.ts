import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AdminDriversService } from './admin-drivers.service';

const doc = (id: string, status = 'SUBMITTED') => ({ id, type: 'LICENSE', status, storageKey: `drivers/d1/${id}.jpg`, expiresAt: null });

function build(over: { docs?: any[]; txDocs?: any[]; guard?: number } = {}) {
  const docs = over.docs ?? [doc('a')];
  const tx: any = {
    driverDocument: {
      findMany: jest.fn().mockResolvedValue((over.txDocs ?? docs).filter((d) => d.status === 'SUBMITTED' || d.status === 'UNDER_REVIEW').map((d) => ({ id: d.id }))),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
    driver: {
      updateMany: jest.fn().mockResolvedValue({ count: over.guard ?? 1 }),
      findUniqueOrThrow: jest.fn().mockResolvedValue({ userId: 'd1', verificationStatus: 'REJECTED', suspended: false }),
    },
  };
  const prisma: any = {
    driver: {
      findUnique: jest.fn().mockResolvedValue({
        userId: 'd1', verificationStatus: 'SUBMITTED', suspended: false, documents: docs, vehicles: [{ id: 'v' }],
        user: { firstName: 'A', lastName: 'B', phone: '+22997123456' },
      }),
      findMany: jest.fn().mockResolvedValue([{ userId: 'd1', user: { firstName: 'A', lastName: 'B', phone: '+22997123456' } }]),
    },
    driverDocument: { findFirst: jest.fn().mockResolvedValue({ id: 'a', storageKey: 'drivers/d1/a.jpg' }) },
    notification: { create: jest.fn() },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const storage: any = { downloadUrl: jest.fn().mockResolvedValue('https://signed') };
  const order: string[] = [];
  const audit: any = { record: jest.fn(async () => void order.push('audit')) };
  storage.downloadUrl.mockImplementation(async () => (order.push('url'), 'https://signed'));
  return { service: new AdminDriversService(prisma, storage, audit), prisma, tx, storage, audit, order };
}

describe('AdminDriversService.detail', () => {
  it('ne renvoie ni lien ni clé de stockage, et masque le téléphone', async () => {
    const { service, storage } = build();
    const res: any = await service.detail('adm', 'd1');
    expect(storage.downloadUrl).not.toHaveBeenCalled();
    expect(JSON.stringify(res)).not.toMatch(/storageKey|https:\/\/signed|drivers\/d1/);
    expect(res.documents[0]).toMatchObject({ id: 'a', type: 'LICENSE', status: 'SUBMITTED' });
    expect(res.user.phone).not.toContain('97123456');
  });
});

describe('AdminDriversService.documentUrl', () => {
  it('journalise (avec documentId) AVANT de remettre un lien de 60 s', async () => {
    const { service, audit, storage, order } = build();
    const res = await service.documentUrl('adm', 'd1', 'a');
    expect(order).toEqual(['audit', 'url']);
    expect(audit.record).toHaveBeenCalledWith('adm', 'DRIVER_DOCUMENT_VIEWED', { type: 'Driver', id: 'd1' }, { documentId: 'a' });
    expect(storage.downloadUrl).toHaveBeenCalledWith('drivers/d1/a.jpg', 60);
    expect(res).toEqual({ url: 'https://signed', expiresInSeconds: 60 });
  });

  it('refuse une pièce qui n’appartient pas à ce conducteur', async () => {
    const { service, prisma, storage } = build();
    prisma.driverDocument.findFirst.mockResolvedValue(null);
    await expect(service.documentUrl('adm', 'd1', 'x')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.driverDocument.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'x', driverId: 'd1' } }));
    expect(storage.downloadUrl).not.toHaveBeenCalled();
  });
});

describe('AdminDriversService.review', () => {
  it('refuse qu’un administrateur décide de son propre dossier', async () => {
    const { service, prisma } = build();
    await expect(service.review('d1', 'd1', { decision: 'REJECTED', note: 'x' } as any)).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('borne la mise à jour aux documents lus et garde l’état lu du conducteur', async () => {
    const { service, tx } = build();
    await service.review('adm', 'd1', { decision: 'REJECTED', note: 'flou' } as any);
    expect(tx.driverDocument.updateMany.mock.calls[0][0].where).toMatchObject({ id: { in: ['a'] } });
    expect(tx.driver.updateMany.mock.calls[0][0].where).toEqual({ userId: 'd1', verificationStatus: 'SUBMITTED' });
  });

  it('409 si un document a été déposé depuis la consultation', async () => {
    const { service, tx } = build({ txDocs: [doc('a'), doc('b')] });
    await expect(service.review('adm', 'd1', { decision: 'REJECTED', note: 'x' } as any)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.driverDocument.updateMany).not.toHaveBeenCalled();
  });

  it('409 si l’état du conducteur a changé (garde sur l’état lu)', async () => {
    const { service } = build({ guard: 0 });
    await expect(service.review('adm', 'd1', { decision: 'REJECTED', note: 'x' } as any)).rejects.toBeInstanceOf(ConflictException);
  });
});
