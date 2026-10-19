import { BadRequestException, ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { IdentityService } from './identity.service';

const FILE = '33333333-3333-4333-8333-333333333333';
const KEY = `identity/u1/${FILE}.jpg`;

function build(over: { user?: any; doc?: any; admin?: number; guard?: number; purgeDays?: number; headOk?: boolean; known?: any } = {}) {
  const tx: any = {
    user: { updateMany: jest.fn().mockResolvedValue({ count: over.guard ?? 1 }), update: jest.fn() },
    identityVerification: {
      create: jest.fn().mockResolvedValue({ id: 'iv1' }),
      updateMany: jest.fn().mockResolvedValue({ count: over.guard ?? 1 }),
    },
    notification: { create: jest.fn() },
  };
  const prisma: any = {
    user: { findUnique: jest.fn().mockResolvedValue(over.user ?? { identityStatus: 'NONE', identityVerifiedAt: null }) },
    identityVerification: {
      findFirst: jest.fn().mockResolvedValue(over.known ?? null),
      findUnique: jest.fn().mockResolvedValue(over.doc === undefined ? { userId: 'u1', status: 'PENDING', storageKey: KEY } : over.doc),
      findMany: jest.fn().mockResolvedValue([]),
    },
    adminRole: { count: jest.fn().mockResolvedValue(over.admin ?? 0) },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const storage: any = {
    headValidated: jest.fn().mockResolvedValue(over.headOk ?? true),
    createUpload: jest.fn().mockResolvedValue({ url: 'u', fields: {}, expiresInSeconds: 300 }),
    downloadUrl: jest.fn().mockResolvedValue('https://signed'),
  };
  const audit: any = { record: jest.fn() };
  const settings: any = { identityRejectedPurgeDays: jest.fn().mockResolvedValue(over.purgeDays ?? 30) };
  return { service: new IdentityService(prisma, storage, audit, settings), prisma, tx, storage, audit };
}

const dto = { documentType: 'ID_CARD', storageKey: KEY } as any;

describe('IdentityService.submit', () => {
  it('crée un dossier PENDING et passe le statut utilisateur à PENDING', async () => {
    const { service, tx, audit } = build();
    await service.submit('u1', dto);
    expect(tx.user.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { identityStatus: 'PENDING' } }),
    );
    expect(tx.identityVerification.create).toHaveBeenCalled();
    expect(audit.record).toHaveBeenCalledWith('u1', 'IDENTITY_SUBMITTED', { type: 'User', id: 'u1' }, { verificationId: 'iv1' });
  });

  it('refuse la clé de stockage d’un autre utilisateur sans interroger le stockage', async () => {
    const { service, storage } = build();
    await expect(service.submit('u1', { ...dto, storageKey: `identity/u2/${FILE}.jpg` })).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.headValidated).not.toHaveBeenCalled();
  });

  it('refuse une clé qui n’a pas la forme exacte des clés d’envoi (traversée, sous-dossier, extension)', async () => {
    const { service, storage } = build();
    for (const storageKey of [`identity/u1/../u2/${FILE}.jpg`, `identity/u1/x/${FILE}.jpg`, `identity/u1/${FILE}.html`, 'identity/u1/a.jpg']) {
      await expect(service.submit('u1', { ...dto, storageKey })).rejects.toBeInstanceOf(ForbiddenException);
    }
    expect(storage.headValidated).not.toHaveBeenCalled();
  });

  it('refuse un second dossier tant qu’un dossier est en attente', async () => {
    const { service } = build({ user: { identityStatus: 'PENDING' } });
    await expect(service.submit('u1', dto)).rejects.toBeInstanceOf(ConflictException);
  });

  it('refuse une identité déjà vérifiée', async () => {
    const { service } = build({ user: { identityStatus: 'VERIFIED' } });
    await expect(service.submit('u1', dto)).rejects.toBeInstanceOf(ConflictException);
  });

  it('perd la course : la garde atomique ne modifie aucune ligne', async () => {
    const { service, tx } = build({ guard: 0 });
    await expect(service.submit('u1', dto)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.identityVerification.create).not.toHaveBeenCalled();
  });

  it('refuse un fichier absent ou invalide', async () => {
    const { service } = build({ headOk: false });
    await expect(service.submit('u1', dto)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuse un fichier déjà enregistré', async () => {
    const { service } = build({ known: { id: 'x' } });
    await expect(service.submit('u1', dto)).rejects.toBeInstanceOf(ConflictException);
  });

  it('signale un utilisateur introuvable', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.submit('u1', dto)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('IdentityService.createUploadUrl', () => {
  it('range le fichier sous le préfixe de l’utilisateur', async () => {
    const { service } = build();
    const res = await service.createUploadUrl('u1', 'application/pdf');
    expect(res.key).toMatch(/^identity\/u1\/.+\.pdf$/);
  });
  it('refuse un format inconnu', async () => {
    const { service } = build();
    await expect(service.createUploadUrl('u1', 'text/html')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('IdentityService.statusFor', () => {
  it('donne le détail (motif de refus) au propriétaire', async () => {
    const { service, prisma } = build({ user: { identityStatus: 'REJECTED', identityVerifiedAt: null } });
    prisma.identityVerification.findFirst.mockResolvedValue({ reviewNote: 'Photo floue', createdAt: new Date() });
    const res: any = await service.statusFor('u1', 'u1');
    expect(res).toMatchObject({ status: 'REJECTED', verified: false, rejectionReason: 'Photo floue' });
  });
  it('donne le détail à un administrateur', async () => {
    const { service } = build({ admin: 1, user: { identityStatus: 'PENDING', identityVerifiedAt: null } });
    expect(await service.statusFor('admin', 'u1')).toMatchObject({ status: 'PENDING' });
  });
  it('ne donne le détail qu’aux rôles de vérification : un autre rôle (support, finance) ne voit que le badge', async () => {
    const { service, prisma } = build({ admin: 0, user: { identityStatus: 'REJECTED', identityVerifiedAt: null } });
    expect(await service.statusFor('support', 'u1')).toEqual({ verified: false });
    expect(prisma.adminRole.count).toHaveBeenCalledWith({ where: { userId: 'support', role: { in: ['VERIFICATION', 'SUPER_ADMIN'] } } });
  });
  it('ne donne que le badge aux tiers', async () => {
    const { service } = build({ user: { identityStatus: 'REJECTED', identityVerifiedAt: null } });
    expect(await service.statusFor('autre', 'u1')).toEqual({ verified: false });
  });
  it('signale un utilisateur inconnu', async () => {
    const { service, prisma } = build();
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.statusFor('a', 'b')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('IdentityService administration', () => {
  it('borne la pagination de la file d’attente', async () => {
    const { service, prisma } = build();
    await service.pending(10_000, -5);
    expect(prisma.identityVerification.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100, skip: 0 }));
    const select = prisma.identityVerification.findMany.mock.calls[0][0].select;
    expect(select.storageKey).toBeUndefined();
  });

  it('masque le numéro de téléphone dans la file d’attente', async () => {
    const { service, prisma } = build();
    prisma.identityVerification.findMany.mockResolvedValue([{ id: 'iv1', userId: 'u1', user: { firstName: 'A', lastName: 'B', phone: '+22997123456' } }]);
    const res: any = await service.pending();
    expect(res[0].user.phone).not.toContain('97123456');
    expect(res[0].user.phone).toMatch(/56$/);
  });

  it('journalise la consultation du document avant de remettre un lien de 60 secondes', async () => {
    const { service, audit, storage } = build();
    const res = await service.documentUrl('admin', 'iv1');
    expect(audit.record).toHaveBeenCalledWith('admin', 'IDENTITY_DOCUMENT_VIEWED', { type: 'User', id: 'u1' }, { verificationId: 'iv1' });
    expect(storage.downloadUrl).toHaveBeenCalledWith(KEY, 60);
    expect(res).toEqual({ url: 'https://signed', expiresInSeconds: 60 });
  });

  it('ne remet aucun lien pour un dossier inconnu', async () => {
    const { service, storage } = build({ doc: null });
    await expect(service.documentUrl('admin', 'x')).rejects.toBeInstanceOf(NotFoundException);
    expect(storage.downloadUrl).not.toHaveBeenCalled();
  });

  it('approuve : garde sur l’état lu, badge, notification et audit', async () => {
    const { service, tx, audit } = build();
    await service.approve('admin', 'iv1');
    expect(tx.identityVerification.updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'iv1', status: 'PENDING' } }));
    expect(tx.user.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ identityStatus: 'VERIFIED' }) }));
    expect(tx.notification.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: 'IDENTITY_VERIFIED' }) }));
    expect(audit.record).toHaveBeenCalledWith('admin', 'IDENTITY_APPROVED', { type: 'User', id: 'u1' }, { verificationId: 'iv1' });
  });

  it('approuve : un administrateur ne peut pas approuver son propre dossier (403, rien d’écrit)', async () => {
    const { service, tx, audit } = build();
    await expect(service.approve('u1', 'iv1')).rejects.toThrow('Vous ne pouvez pas décider de votre propre dossier');
    await expect(service.approve('u1', 'iv1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.identityVerification.updateMany).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('rejette : un administrateur ne peut pas décider de son propre dossier (403)', async () => {
    const { service, tx } = build();
    await expect(service.reject('u1', 'iv1', { reason: 'Photo floue' })).rejects.toBeInstanceOf(ForbiddenException);
    expect(tx.identityVerification.updateMany).not.toHaveBeenCalled();
  });

  it('approuve : la décision concurrente a déjà été prise (409, rien d’écrit)', async () => {
    const { service, tx, audit } = build({ guard: 0 });
    await expect(service.approve('admin', 'iv1')).rejects.toBeInstanceOf(ConflictException);
    expect(tx.user.update).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('approuve : refuse un dossier déjà traité ou inconnu', async () => {
    await expect(build({ doc: { userId: 'u1', status: 'VERIFIED' } }).service.approve('a', 'x')).rejects.toBeInstanceOf(ConflictException);
    await expect(build({ doc: null }).service.approve('a', 'x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('rejette : motif obligatoire', async () => {
    const { service } = build();
    await expect(service.reject('admin', 'iv1', { reason: '   ' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejette : fixe purgeAfter selon le délai configuré et retire le badge', async () => {
    const { service, tx } = build({ purgeDays: 10 });
    const before = Date.now();
    const res = await service.reject('admin', 'iv1', { reason: 'Photo floue' });
    const days = (res.purgeAfter.getTime() - before) / 86_400_000;
    expect(days).toBeGreaterThan(9.99);
    expect(days).toBeLessThan(10.01);
    expect(tx.user.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { identityStatus: 'REJECTED', identityVerifiedAt: null } }),
    );
    expect(tx.notification.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: 'IDENTITY_REJECTED' }) }));
  });

  it('rejette : peut révoquer une vérification accordée, avec trace', async () => {
    const { service, audit } = build({ doc: { userId: 'u1', status: 'VERIFIED' } });
    await service.reject('admin', 'iv1', { reason: 'Document falsifié' });
    expect(audit.record).toHaveBeenCalledWith('admin', 'IDENTITY_REJECTED', { type: 'User', id: 'u1' }, expect.objectContaining({ revoked: true }));
  });

  it('rejette : perd la course contre une approbation (409)', async () => {
    const { service, tx } = build({ guard: 0 });
    await expect(service.reject('admin', 'iv1', { reason: 'Photo floue' })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.user.update).not.toHaveBeenCalled();
  });
});
