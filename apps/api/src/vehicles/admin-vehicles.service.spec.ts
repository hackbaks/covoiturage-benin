import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { AdminVehiclesService } from './admin-vehicles.service';
import { presentTripVehicle } from './vehicle-presenter';

const future = new Date(Date.now() + 365 * 86_400_000);
/** Pièces exigées d'un véhicule : carte grise (sans échéance) et assurance (datée), déposées mais pas encore examinées. */
const VALID_DOCS = [
  { id: 'd1', type: 'VEHICLE_REGISTRATION', status: 'SUBMITTED', expiresAt: null, vehicleId: 'v1' },
  { id: 'd2', type: 'INSURANCE', status: 'SUBMITTED', expiresAt: future, vehicleId: 'v1' },
];
const VEHICLE = { id: 'v1', plate: 'AB', driverId: 'u1', verification: 'PENDING', driver: { user: { countryId: 'c1' } }, _count: { photos: 2 } };

function build(over: { vehicle?: any; guard?: number; documents?: any[] } = {}) {
  const tx: any = {
    vehicle: { updateMany: jest.fn().mockResolvedValue({ count: over.guard ?? 1 }) },
    driverDocument: { updateMany: jest.fn().mockResolvedValue({ count: 2 }) },
    notification: { create: jest.fn() },
  };
  const prisma: any = {
    vehicle: {
      findUnique: jest.fn().mockResolvedValue(
        over.vehicle === undefined ? VEHICLE : over.vehicle,
      ),
      findMany: jest.fn().mockResolvedValue([
        { id: 'v1', plate: 'AB', driver: { user: { firstName: 'A', lastName: 'B', phone: '+229' } }, photos: [{ id: 'p1', position: 0, storageKey: 'k1' }] },
      ]),
    },
    driverDocument: {
      findMany: jest.fn().mockResolvedValue(over.documents ?? VALID_DOCS.map((d) => ({ ...d, storageKey: `doc-${d.id}` }))),
      findFirst: jest.fn(),
      updateMany: jest.fn(),
    },
    $transaction: jest.fn(async (fn: any) => fn(tx)),
  };
  const storage: any = { downloadUrl: jest.fn().mockImplementation(async (k: string) => `signed:${k}`) };
  const audit: any = { record: jest.fn() };
  return { service: new AdminVehiclesService(prisma, storage, audit), prisma, tx, audit, storage };
}

describe('AdminVehiclesService.verify', () => {
  it('approuve : garde sur l’état lu, notification, audit', async () => {
    const { service, tx, audit } = build();
    await service.verify('adm', 'v1', { decision: 'approve' });
    expect(tx.vehicle.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'v1', verification: 'PENDING' }, data: expect.objectContaining({ verification: 'VERIFIED', verifiedBy: 'adm' }) }),
    );
    expect(tx.notification.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ type: 'VEHICLE_VERIFIED', userId: 'u1' }) }));
    expect(audit.record).toHaveBeenCalledWith('adm', 'VEHICLE_VERIFIED', { type: 'Vehicle', id: 'v1' }, { reason: null });
  });

  it('vérifie en même temps les pièces examinées avec le véhicule', async () => {
    const { service, tx } = build();
    await service.verify('adm', 'v1', { decision: 'approve' });
    expect(tx.driverDocument.updateMany).toHaveBeenCalledWith({
      where: { vehicleId: 'v1', status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
      data: { status: 'VERIFIED', reviewedBy: 'adm' },
    });
  });

  it('n’approuve pas un véhicule dont une pièce exigée manque, est refusée, expirée ou sans échéance', async () => {
    const past = new Date(Date.now() - 86_400_000);
    const cases: [string, any[]][] = [
      ['sans aucune pièce', []],
      ['sans assurance', [VALID_DOCS[0]]],
      ['assurance refusée', [VALID_DOCS[0], { ...VALID_DOCS[1], status: 'REJECTED' }]],
      ['assurance expirée', [VALID_DOCS[0], { ...VALID_DOCS[1], expiresAt: past }]],
      ['assurance sans échéance', [VALID_DOCS[0], { ...VALID_DOCS[1], expiresAt: null }]],
    ];
    for (const [label, documents] of cases) {
      const { service, tx } = build({ documents });
      const error = await service.verify('adm', 'v1', { decision: 'approve' }).catch((e) => e);
      expect([label, error]).toEqual([label, expect.any(BadRequestException)]);
      expect(error.getResponse().reasons.length).toBeGreaterThan(0);
      expect(tx.vehicle.updateMany).not.toHaveBeenCalled();
    }
  });

  it('un refus ne dépend pas des pièces et ne les touche pas', async () => {
    const { service, tx } = build({ documents: [] });
    await service.verify('adm', 'v1', { decision: 'reject', reason: 'Photo floue' });
    expect(tx.driverDocument.updateMany).not.toHaveBeenCalled();
  });

  it('refuse sans motif', async () => {
    const { service } = build();
    await expect(service.verify('adm', 'v1', { decision: 'reject', reason: '  ' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('refuse avec motif : enregistre le motif et le notifie', async () => {
    const { service, tx, audit } = build();
    await service.verify('adm', 'v1', { decision: 'reject', reason: 'Plaque illisible' });
    expect(tx.vehicle.updateMany.mock.calls[0][0].data).toMatchObject({ verification: 'REJECTED', rejectionReason: 'Plaque illisible' });
    expect(tx.notification.create.mock.calls[0][0].data.payload).toEqual({ note: 'Plaque illisible' });
    expect(audit.record).toHaveBeenCalledWith('adm', 'VEHICLE_REJECTED', { type: 'Vehicle', id: 'v1' }, { reason: 'Plaque illisible' });
  });

  it('exige au moins une photo pour approuver', async () => {
    const { service } = build({ vehicle: { ...VEHICLE, _count: { photos: 0 } } });
    await expect(service.verify('adm', 'v1', { decision: 'approve' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ne ré-approuve pas un véhicule déjà vérifié, mais permet de le révoquer', async () => {
    const verified = { ...VEHICLE, verification: 'VERIFIED', _count: { photos: 1 } };
    await expect(build({ vehicle: verified }).service.verify('adm', 'v1', { decision: 'approve' })).rejects.toBeInstanceOf(ConflictException);
    await expect(build({ vehicle: verified }).service.verify('adm', 'v1', { decision: 'reject', reason: 'Fraude' })).resolves.toMatchObject({ verification: 'REJECTED' });
  });

  it('un seul gagne : la garde ne modifie aucune ligne (409, pas d’audit)', async () => {
    const { service, audit, tx } = build({ guard: 0 });
    await expect(service.verify('adm', 'v1', { decision: 'approve' })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.notification.create).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('signale un véhicule inconnu', async () => {
    const { service } = build({ vehicle: null });
    await expect(service.verify('adm', 'x', { decision: 'approve' })).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('AdminVehiclesService consultation', () => {
  it('liste la file avec des photos en liens signés', async () => {
    const { service, prisma } = build();
    const res: any = await service.pending(9999, -1);
    expect(prisma.vehicle.findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 100, skip: 0 }));
    expect(res[0].photos[0].url).toBe('signed:k1');
    expect(res[0].owner.firstName).toBe('A');
  });

  it('journalise la consultation du détail et signe les justificatifs', async () => {
    const { service, prisma, audit } = build();
    prisma.vehicle.findUnique.mockResolvedValue({ id: 'v1', photos: [{ id: 'p1', position: 0, storageKey: 'k1' }] });
    const res: any = await service.detail('adm', 'v1');
    const insurance = res.documents.find((d: any) => d.type === 'INSURANCE');
    expect(insurance).toMatchObject({ type: 'INSURANCE', url: 'signed:doc-d2' });
    expect(res.documents.every((d: any) => d.storageKey === undefined)).toBe(true);
    expect(audit.record).toHaveBeenCalledWith('adm', 'VEHICLE_DOCUMENTS_VIEWED', { type: 'Vehicle', id: 'v1' });
  });

  it('détail : véhicule inconnu', async () => {
    const { service } = build({ vehicle: null });
    await expect(service.detail('adm', 'x')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('presentTripVehicle', () => {
  const row: any = {
    id: 'v1', brand: 'Toyota', model: 'Yaris', color: 'Blanc', plate: 'AB 1', seats: 4, verification: 'VERIFIED',
    photos: [{ storageKey: 'a' }, { storageKey: 'b' }],
  };
  const storage = { downloadUrl: async (k: string) => `signed:${k}` };

  it('masque la plaque, signe les photos et affiche le badge', async () => {
    const res: any = await presentTripVehicle(storage, row, false);
    expect(res.plate).toBeUndefined();
    expect(res.verified).toBe(true);
    expect(res.photos).toEqual(['signed:a', 'signed:b']);
    expect(res.verification).toBeUndefined();
  });
  it('montre la plaque aux personnes autorisées', async () => {
    expect(((await presentTripVehicle(storage, row, true)) as any).plate).toBe('AB 1');
  });
  it('n’expose aucune photo sans stockage et n’affiche pas le badge d’un véhicule en attente', async () => {
    const res: any = await presentTripVehicle(undefined, { ...row, verification: 'PENDING' }, false);
    expect(res.photos).toEqual([]);
    expect(res.verified).toBe(false);
  });
});

describe('AdminVehiclesService.reviewDocument', () => {
  const doc = { id: 'd2', type: 'INSURANCE', driverId: 'u1', status: 'SUBMITTED' };
  function setup(over: { doc?: any; guard?: number } = {}) {
    const b = build();
    b.prisma.driverDocument.findFirst.mockResolvedValue(over.doc === undefined ? doc : over.doc);
    b.tx.driverDocument.updateMany.mockResolvedValue({ count: over.guard ?? 1 });
    return b;
  }

  it('valide la pièce avec garde sur l’état lu, notifie le conducteur et journalise', async () => {
    const { service, tx, audit, prisma } = setup();
    const res = await service.reviewDocument('adm', 'v1', 'd2', { decision: 'VERIFIED' });
    expect(prisma.driverDocument.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'd2', vehicleId: 'v1' } }));
    expect(tx.driverDocument.updateMany).toHaveBeenCalledWith({ where: { id: 'd2', status: 'SUBMITTED' }, data: { status: 'VERIFIED', reviewedBy: 'adm', reviewNote: null } });
    expect(tx.notification.create.mock.calls[0][0].data).toMatchObject({ userId: 'u1', type: 'DOCUMENT_VERIFIED' });
    expect(audit.record).toHaveBeenCalledWith('adm', 'VEHICLE_DOCUMENT_VERIFIED', { type: 'Vehicle', id: 'v1' }, expect.objectContaining({ documentId: 'd2', documentType: 'INSURANCE', from: 'SUBMITTED' }));
    expect(res).toMatchObject({ id: 'd2', status: 'VERIFIED' });
  });

  it('exige un motif pour refuser ou demander un complément, pas pour valider', async () => {
    const { service } = setup();
    await expect(service.reviewDocument('adm', 'v1', 'd2', { decision: 'REJECTED' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.reviewDocument('adm', 'v1', 'd2', { decision: 'TO_COMPLETE', note: '  ' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.reviewDocument('adm', 'v1', 'd2', { decision: 'REJECTED', note: 'Illisible' })).resolves.toMatchObject({ status: 'REJECTED' });
  });

  it('transmet le motif au conducteur et corrige la date d’expiration lue sur la pièce', async () => {
    const { service, tx } = setup();
    const expiresAt = new Date('2027-05-01T00:00:00Z');
    await service.reviewDocument('adm', 'v1', 'd2', { decision: 'VERIFIED', note: 'Date corrigée', expiresAt });
    expect(tx.driverDocument.updateMany.mock.calls[0][0].data).toMatchObject({ reviewNote: 'Date corrigée', expiresAt });
    expect(tx.notification.create.mock.calls[0][0].data.payload).toMatchObject({ note: 'Date corrigée', documentLabel: "attestation d'assurance" });
  });

  it('pièce inconnue ou d’un autre véhicule : 404 sans rien modifier', async () => {
    const { service, tx } = setup({ doc: null });
    await expect(service.reviewDocument('adm', 'v1', 'd2', { decision: 'VERIFIED' })).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.driverDocument.updateMany).not.toHaveBeenCalled();
  });

  it('deux décisions simultanées : une seule passe, l’autre reçoit 409 sans notification ni audit', async () => {
    const { service, tx, audit } = setup({ guard: 0 });
    await expect(service.reviewDocument('adm', 'v1', 'd2', { decision: 'VERIFIED' })).rejects.toBeInstanceOf(ConflictException);
    expect(tx.notification.create).not.toHaveBeenCalled();
    expect(audit.record).not.toHaveBeenCalled();
  });
});
