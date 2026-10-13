import { RetentionService } from './retention.service';

function build(rows: { id: string; userId: string; storageKey: string }[], failing = new Set<string>()) {
  const prisma: any = {
    identityVerification: { findMany: jest.fn().mockResolvedValue(rows), delete: jest.fn().mockResolvedValue({}) },
    auditLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const storage: any = {
    delete: jest.fn(async (k: string) => {
      if (failing.has(k)) throw new Error('stockage indisponible');
    }),
  };
  const service: any = new RetentionService(prisma, storage, { get: () => true } as any);
  return { run: (now: Date): Promise<number> => service.purgeRejectedIdentities(now), prisma, storage };
}

describe('RetentionService : documents d’identité rejetés', () => {
  const now = new Date('2026-10-12T00:00:00Z');

  it('ne cible que les dossiers rejetés dont la date de purge est échue', async () => {
    const { run, prisma } = build([]);
    await run(now);
    expect(prisma.identityVerification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { status: 'REJECTED', purgeAfter: { lte: now } } }),
    );
  });

  it('supprime l’objet de stockage avant la ligne et conserve une trace d’audit sans donnée personnelle', async () => {
    const { run, prisma, storage } = build([{ id: 'iv1', userId: 'u1', storageKey: 'identity/u1/a.jpg' }]);
    expect(await run(now)).toBe(1);
    expect(storage.delete.mock.invocationCallOrder[0]).toBeLessThan(prisma.identityVerification.delete.mock.invocationCallOrder[0]);
    expect(prisma.auditLog.create).toHaveBeenCalledWith({
      data: { actorId: null, action: 'IDENTITY_PURGED', targetType: 'User', targetId: 'u1', metadata: { verificationId: 'iv1' } },
    });
  });

  it('un échec de stockage ne bloque pas les autres dossiers et garde la ligne', async () => {
    const { run, prisma } = build(
      [
        { id: 'iv1', userId: 'u1', storageKey: 'bloque' },
        { id: 'iv2', userId: 'u2', storageKey: 'ok' },
      ],
      new Set(['bloque']),
    );
    expect(await run(now)).toBe(1);
    expect(prisma.identityVerification.delete).toHaveBeenCalledTimes(1);
    expect(prisma.identityVerification.delete).toHaveBeenCalledWith({ where: { id: 'iv2' } });
  });

  it('un audit qui échoue ne fait pas échouer la purge', async () => {
    const { run, prisma } = build([{ id: 'iv1', userId: 'u1', storageKey: 'k' }]);
    prisma.auditLog.create.mockRejectedValue(new Error('base occupée'));
    expect(await run(now)).toBe(1);
  });
});
