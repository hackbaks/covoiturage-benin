import type { DriverDocumentV2, DriverProfileV2 } from '../src/api/stage8-driver';
import { criteriaToFix, docKind, documentProgress, driverStatusSummary, publishCriteria, requiredSlots, slotDetail, slotFor, validateDeposit } from '../src/driver/dossier';

const NOW = new Date('2026-10-20T10:00:00Z');
const doc = (over: Partial<DriverDocumentV2> = {}): DriverDocumentV2 => ({ id: 'd', type: 'ID_CARD', status: 'VERIFIED', expiresAt: null, reviewNote: null, createdAt: '2026-10-01T00:00:00Z', vehicleId: null, ...over });
const profile = (over: Partial<DriverProfileV2> = {}): DriverProfileV2 => ({
  userId: 'u', verificationStatus: 'UNDER_REVIEW', rejectionReason: null, suspended: false, status: 'PENDING_REVIEW', complementsRequested: false,
  requiredDocuments: { version: 1, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] },
  documents: [], vehicles: [{ id: 'v1', plate: 'BB 1234 RB', brand: 'Toyota', model: 'Corolla', color: 'Gris', seats: 3, active: true }],
  eligibility: { eligible: false, reasons: [], vehicles: [{ vehicleId: 'v1', plate: 'BB 1234 RB', publishable: false, reasons: [] }] }, ...over,
});

describe('statut du dossier', () => {
  it('affiche « Complément demandé » pour un dossier en examen avec complément', () => {
    expect(driverStatusSummary('PENDING_REVIEW', true).label).toBe('Complément demandé');
    expect(driverStatusSummary('PENDING_REVIEW', false).label).toBe('En examen');
  });
  it('donne un libellé et une teinte à chaque statut', () => {
    expect(driverStatusSummary('APPROVED')).toMatchObject({ label: 'Approuvé', tone: 'good' });
    expect(driverStatusSummary('SUSPENDED').tone).toBe('bad');
    expect(driverStatusSummary('EXPIRED').label).toBe('Expiré');
    expect(driverStatusSummary('DRAFT').label).toBe('Incomplet');
  });
});

describe('état d’une pièce', () => {
  const req = ['INSURANCE'] as const;
  it('refusée, échue ou sans date exigée ne comptent pas', () => {
    expect(docKind(doc({ status: 'REJECTED' }), req, NOW)).toBe('REJECTED');
    expect(docKind(doc({ expiresAt: '2026-01-01T00:00:00Z' }), req, NOW)).toBe('EXPIRED');
    expect(docKind(doc({ type: 'INSURANCE' }), req, NOW)).toBe('NO_EXPIRY');
    expect(docKind(doc({ status: 'TO_COMPLETE' }), req, NOW)).toBe('TO_COMPLETE');
    expect(docKind(doc({ status: 'UNDER_REVIEW' }), req, NOW)).toBe('PENDING');
    expect(docKind(doc(), req, NOW)).toBe('VERIFIED');
  });
  it('une pièce de renouvellement remplace la refusée, sans mélanger les véhicules', () => {
    const docs = [doc({ id: 'old', status: 'REJECTED', createdAt: '2026-09-01T00:00:00Z' }), doc({ id: 'new', status: 'UNDER_REVIEW' }), doc({ id: 'other', vehicleId: 'v9', status: 'VERIFIED' })];
    expect(slotFor(docs, 'ID_CARD', null, [], NOW)).toMatchObject({ kind: 'PENDING', doc: { id: 'new' } });
    expect(slotFor(docs, 'ID_CARD', 'v1', [], NOW).kind).toBe('MISSING');
  });
  it('décrit chaque état avec des faits', () => {
    expect(slotDetail({ kind: 'MISSING', doc: null, vehicle: null, needsVehicle: false })).toBe('Pièce obligatoire non transmise');
    expect(slotDetail({ kind: 'REJECTED', doc: doc({ reviewNote: 'Photo floue' }), vehicle: null, needsVehicle: false })).toBe('Photo floue');
    expect(slotDetail({ kind: 'MISSING', doc: null, vehicle: null, needsVehicle: true })).toBe('Ajoute d’abord un véhicule');
  });
});

describe('progression et critères', () => {
  it('compte les pièces validées sur les pièces exigées (conducteur + véhicule de référence)', () => {
    const p = profile({ documents: [doc({ id: 'a' }), doc({ id: 'b', type: 'DRIVING_LICENSE' }), doc({ id: 'c', type: 'VEHICLE_REGISTRATION', vehicleId: 'v1', status: 'UNDER_REVIEW' })] });
    expect(documentProgress(p, NOW)).toMatchObject({ done: 2, total: 4, ratio: 0.5 });
  });
  it('sans véhicule, les pièces du véhicule comptent comme manquantes et renvoient vers l’ajout', () => {
    const p = profile({ vehicles: [], eligibility: { eligible: false, reasons: [], vehicles: [] } });
    const slots = requiredSlots(p, NOW);
    expect(slots).toHaveLength(4);
    expect(slots.filter((s) => s.needsVehicle)).toHaveLength(2);
    const vehicle = publishCriteria(p, NOW).find((c) => c.key === 'vehicle')!;
    expect(vehicle).toMatchObject({ kind: 'bad', badge: 'Aucun', target: { pathname: '/driver/vehicle-new' } });
  });
  it('liste les critères réels et compte ceux à régler', () => {
    const p = profile({ status: 'DRAFT', documents: [doc({ type: 'INSURANCE', vehicleId: 'v1', status: 'VERIFIED', expiresAt: '2027-01-01T00:00:00Z' })] });
    const list = publishCriteria(p, NOW);
    expect(list.map((c) => c.key)).toEqual(['review', 'driver:ID_CARD', 'driver:DRIVING_LICENSE', 'vehicle', 'v1:VEHICLE_REGISTRATION', 'v1:INSURANCE']);
    expect(list.find((c) => c.key === 'v1:INSURANCE')!.kind).toBe('good');
    expect(list.find((c) => c.key === 'driver:ID_CARD')!.target).toEqual({ pathname: '/driver/piece-new', params: { type: 'ID_CARD' } });
    expect(criteriaToFix(list)).toBe(4);
  });
  it('ajoute le compte aux critères quand il est suspendu', () => {
    const list = publishCriteria(profile({ status: 'SUSPENDED', suspended: true }), NOW);
    expect(list[0]).toMatchObject({ key: 'account', kind: 'bad', badge: 'Suspendu' });
  });
});

describe('validation du dépôt', () => {
  const file = { size: 1000 };
  it('exige la date pour l’assurance et refuse une date échue ou illisible', () => {
    expect(validateDeposit({ type: 'INSURANCE', expiryInput: '', expiryRequired: true, file, now: NOW }).error).toMatch(/obligatoire/);
    expect(validateDeposit({ type: 'INSURANCE', expiryInput: '31/02/2027', expiryRequired: true, file, now: NOW }).error).toMatch(/invalide/);
    expect(validateDeposit({ type: 'INSURANCE', expiryInput: '01/01/2020', expiryRequired: true, file, now: NOW }).error).toMatch(/échue/);
  });
  it('accepte une date future et renvoie la date ISO', () => {
    const r = validateDeposit({ type: 'INSURANCE', expiryInput: '31/12/2027', expiryRequired: true, file, now: NOW });
    expect(r.error).toBeNull();
    expect(r.expiresAt).toBe('2027-12-31T22:59:00.000Z');
  });
  it('exige un fichier de 5 Mo maximum, et pas de date pour une pièce sans échéance', () => {
    expect(validateDeposit({ type: 'ID_CARD', expiryInput: '', expiryRequired: false, file: null, now: NOW }).error).toMatch(/Ajoute/);
    expect(validateDeposit({ type: 'ID_CARD', expiryInput: '', expiryRequired: false, file: { size: 6 * 1024 * 1024 }, now: NOW }).error).toMatch(/5 Mo/);
    expect(validateDeposit({ type: 'ID_CARD', expiryInput: '', expiryRequired: false, file, now: NOW }).error).toBeNull();
  });
});
