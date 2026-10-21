import { isSuspensionCancellation, type DriverDocumentView, type DriverForVehicles } from '../src/api/stage8-vehicles';
import { expiryError, parseExpiry } from '../src/vehicles/documents';
import { fixSummary, vehicleIssues, vehicleState, VEHICLE_STATE_LABEL, VEHICLE_STATE_TONE } from '../src/vehicles/state';
import { cancelCauseLabel, cancellationsDetail, expiredDocuments, expiredLine, reasonLine, suspendedLine, suspensionCause, suspensionTitle, tripRefundLine } from '../src/vehicles/suspension';
import { buildVehicleViews } from '../src/vehicles/views';

jest.mock('../src/api', () => ({ documentUploadUrl: jest.fn(), registerDocument: jest.fn(), createVehicle: jest.fn(), addVehiclePhotos: jest.fn(), vehiclePhotoUploadUrl: jest.fn() }));

const NOW = new Date('2026-06-01T10:00:00Z');
const doc = (over: Partial<DriverDocumentView>): DriverDocumentView => ({ id: 'd', type: 'INSURANCE', status: 'VERIFIED', expiresAt: '2027-01-01T00:00:00Z', reviewNote: null, vehicleId: 'v1', ...over });
const vehicle = { id: 'v1', plate: 'BB 1234 RB', brand: 'Toyota', model: 'Corolla', color: 'Gris', seats: 3, active: true, verification: 'VERIFIED' as const };

describe('pièces d’un véhicule', () => {
  it('signale une carte grise et une assurance absentes', () => {
    const issues = vehicleIssues('v1', [], undefined, NOW);
    expect(issues.map((i) => [i.type, i.kind])).toEqual([['VEHICLE_REGISTRATION', 'MISSING'], ['INSURANCE', 'MISSING']]);
    expect(issues[0].needsUpload).toBe(true);
  });

  it('ignore les pièces des autres véhicules', () => {
    const issues = vehicleIssues('v1', [doc({ vehicleId: 'v2' })], undefined, NOW);
    expect(issues.find((i) => i.type === 'INSURANCE')?.kind).toBe('MISSING');
  });

  it('distingue expirée, refusée, sans échéance et en examen', () => {
    const issues = vehicleIssues(
      'v1',
      [
        doc({ id: 'a', type: 'VEHICLE_REGISTRATION', status: 'REJECTED', expiresAt: null, reviewNote: 'Illisible' }),
        doc({ id: 'b', type: 'INSURANCE', expiresAt: '2026-02-15T12:00:00Z' }),
      ],
      undefined,
      NOW,
    );
    expect(issues[0]).toMatchObject({ kind: 'REJECTED', problem: 'refusée : Illisible' });
    expect(issues[1]).toMatchObject({ kind: 'EXPIRED', problem: 'expirée le 15/02/2026' });
    const noExpiry = vehicleIssues('v1', [doc({ type: 'INSURANCE', expiresAt: null }), doc({ id: 'c', type: 'VEHICLE_REGISTRATION', expiresAt: null })], undefined, NOW);
    expect(noExpiry).toHaveLength(1);
    expect(noExpiry[0].kind).toBe('NO_EXPIRY');
    const pending = vehicleIssues('v1', [doc({ type: 'INSURANCE', status: 'UNDER_REVIEW' }), doc({ id: 'c', type: 'VEHICLE_REGISTRATION', expiresAt: null })], undefined, NOW);
    expect(pending).toEqual([expect.objectContaining({ type: 'INSURANCE', kind: 'PENDING', needsUpload: false })]);
  });

  it('un renouvellement valable remplace la pièce expirée', () => {
    const docs = [doc({ id: 'old', expiresAt: '2026-01-01T00:00:00Z' }), doc({ id: 'new', expiresAt: '2027-05-01T00:00:00Z' }), doc({ id: 'cg', type: 'VEHICLE_REGISTRATION', expiresAt: null })];
    expect(vehicleIssues('v1', docs, undefined, NOW)).toEqual([]);
  });
});

describe('état d’un véhicule', () => {
  const base = { vehicle, driverBlocked: false, issues: [] };
  it('priorité : bloqué, désactivé, expirée, manquantes, examen, actif', () => {
    const expired = vehicleIssues('v1', [doc({ expiresAt: '2026-01-01T00:00:00Z' })], undefined, NOW);
    expect(vehicleState({ ...base, driverBlocked: true })).toBe('BLOCKED');
    expect(vehicleState({ ...base, vehicle: { ...vehicle, verification: 'REJECTED' } })).toBe('BLOCKED');
    expect(vehicleState({ ...base, vehicle: { ...vehicle, active: false } })).toBe('INACTIVE');
    expect(vehicleState({ ...base, issues: expired })).toBe('EXPIRED');
    expect(vehicleState({ ...base, issues: vehicleIssues('v1', [], undefined, NOW) })).toBe('MISSING');
    expect(vehicleState({ ...base, issues: [{ type: 'INSURANCE', kind: 'PENDING', label: 'Assurance', problem: '', fix: '', needsUpload: false }] })).toBe('REVIEW');
    expect(vehicleState(base)).toBe('ACTIVE');
    expect(vehicleState({ ...base, eligibility: { vehicleId: 'v1', plate: 'x', publishable: false, reasons: ['?'] } })).toBe('REVIEW');
  });

  it('chaque état a un libellé et une teinte', () => {
    expect(VEHICLE_STATE_LABEL.ACTIVE).toBe('Actif');
    expect(VEHICLE_STATE_LABEL.MISSING).toBe('Pièces manquantes');
    expect(VEHICLE_STATE_LABEL.EXPIRED).toBe('Pièce expirée');
    expect(VEHICLE_STATE_LABEL.BLOCKED).toBe('Bloqué');
    expect(VEHICLE_STATE_TONE.ACTIVE).toBe('good');
    expect(VEHICLE_STATE_TONE.BLOCKED).toBe('bad');
  });

  it('résume ce qu’il faut corriger', () => {
    const issues = vehicleIssues('v1', [doc({ expiresAt: '2026-02-15T12:00:00Z' })], undefined, NOW);
    expect(fixSummary('EXPIRED', issues)).toContain('Assurance expirée le 15/02/2026');
    expect(fixSummary('ACTIVE', [])).toBe('');
  });

  it('construit les vues depuis le profil conducteur (compte bloqué = tous bloqués)', () => {
    const driver: DriverForVehicles = { userId: 'u', status: 'EXPIRED', suspended: true, suspendedFor: 'DOCUMENT_EXPIRED', documents: [], vehicles: [vehicle], eligibility: { eligible: false, reasons: [] } };
    expect(buildVehicleViews(driver, NOW)[0].state).toBe('BLOCKED');
    expect(buildVehicleViews({ ...driver, status: 'APPROVED', suspended: false }, NOW)[0].state).toBe('MISSING');
  });
});

describe('date d’expiration saisie', () => {
  it('lit JJ/MM/AAAA et refuse les dates qui n’existent pas', () => {
    expect(parseExpiry('15/02/2030')?.toISOString()).toBe('2030-02-15T22:59:59.000Z');
    expect(parseExpiry('1-3-2030')).not.toBeNull();
    expect(parseExpiry('31/02/2030')).toBeNull();
    expect(parseExpiry('abc')).toBeNull();
  });
  it('exige une date future, et obligatoire pour l’assurance', () => {
    expect(expiryError('', true, NOW)).toMatch(/obligatoire|Indique/);
    expect(expiryError('', false, NOW)).toBeNull();
    expect(expiryError('01/01/2020', true, NOW)).toMatch(/déjà passée/);
    expect(expiryError('01/01/2028', true, NOW)).toBeNull();
    expect(expiryError('01/01/2099', true, NOW)).toMatch(/trop lointaine/);
  });
});

describe('suspension : date, motif, bilan', () => {
  it('date et motif absents : rien', () => {
    expect(suspendedLine('2026-02-15T12:00:00Z')).toBe('Suspendu le 15/02/2026');
    expect(suspendedLine(null)).toBeNull();
    expect(reasonLine('  Fraude  ')).toBe('Motif : Fraude');
    expect(reasonLine('   ')).toBeNull();
    expect(reasonLine(null)).toBeNull();
  });
  it('bilan des trajets annulés', () => {
    expect(cancellationsDetail({ count: 0, refundedPassengers: 0, refundedXof: 0 })).toEqual(['Aucun trajet à venir n’a été annulé.']);
    expect(cancellationsDetail({ count: 1, refundedPassengers: 1, refundedXof: 0 })).toEqual(['1 trajet annulé', '1 passager remboursé']);
    expect(cancellationsDetail({ count: 2, refundedPassengers: 3, refundedXof: 6000 }).join('|')).toMatch(/2 trajets annulés\|3 passagers remboursés\|Frais restitués : 6\s000\sFCFA/);
  });
  it('cause et remboursement par trajet', () => {
    expect(cancelCauseLabel('DRIVER_SUSPENDED')).toBe('Annulé : compte suspendu');
    expect(cancelCauseLabel('DOCUMENT_EXPIRED')).toBe('Annulé : pièce expirée');
    expect(cancelCauseLabel(null)).toBe('Annulé');
    expect(tripRefundLine({})).toBe('Aucun passager à rembourser');
    expect(tripRefundLine({ refundedPassengers: 1, refundedXof: 0 })).toBe('1 passager remboursé');
  });
  it('seules les annulations par blocage sont retenues', () => {
    expect(isSuspensionCancellation({ cancelReason: 'DRIVER' })).toBe(false);
    expect(isSuspensionCancellation({ cancelReason: 'ADMIN' })).toBe(false);
    expect(isSuspensionCancellation({ cancelReason: null })).toBe(false);
    expect(isSuspensionCancellation({ cancelReason: 'DRIVER_SUSPENDED' })).toBe(true);
    expect(isSuspensionCancellation({ cancelReason: 'DOCUMENT_EXPIRED' })).toBe(true);
  });
});

describe('compte suspendu', () => {
  it('titre et cause selon le statut', () => {
    expect(suspensionTitle('SUSPENDED')).toBe('Compte suspendu');
    expect(suspensionTitle('EXPIRED')).toMatch(/expirée/);
    expect(suspensionCause('ADMIN', 'SUSPENDED')).toMatch(/équipe/);
    expect(suspensionCause('DOCUMENT_EXPIRED', 'EXPIRED')).toMatch(/expiration/);
  });
  it('liste les pièces expirées avec la plaque et ignore les renouvelées', () => {
    const docs = [
      doc({ id: 'x', expiresAt: '2026-02-15T12:00:00Z' }),
      doc({ id: 'y', type: 'ID_CARD', vehicleId: null, expiresAt: '2025-01-01T00:00:00Z' }),
      doc({ id: 'z', type: 'ID_CARD', vehicleId: null, expiresAt: '2030-01-01T00:00:00Z' }),
    ];
    const list = expiredDocuments(docs, { v1: 'BB 1234 RB' }, NOW);
    expect(list.map((e) => e.id)).toEqual(['x']);
    expect(expiredLine(list[0])).toBe('Assurance (BB 1234 RB) : expirée le 15/02/2026');
  });
});
