import { DocumentType as T, VerificationStatus as S } from '@prisma/client';
import { DEFAULT_DOCUMENT_REQUIREMENTS as REQ, RequirementDoc, documentLabel, vehicleDocumentIssues } from './document-requirements';

const now = new Date('2026-10-12T00:00:00Z');
const future = new Date('2027-10-12T00:00:00Z');
const past = new Date('2026-01-01T00:00:00Z');
const V = { id: 'v1', plate: 'AB 1234' };
const doc = (type: T, o: Partial<RequirementDoc> = {}): RequirementDoc => ({ type, expiresAt: null, status: S.VERIFIED, vehicleId: 'v1', ...o });
const good = [doc(T.VEHICLE_REGISTRATION), doc(T.INSURANCE, { expiresAt: future })];

describe('vehicleDocumentIssues', () => {
  it('par défaut : carte grise et assurance exigées', () => {
    expect(REQ.vehicle).toEqual([T.VEHICLE_REGISTRATION, T.INSURANCE]);
    expect(REQ.expiryRequired).toEqual([T.INSURANCE]);
  });

  it('véhicule en règle : aucune raison', () => {
    expect(vehicleDocumentIssues(V, good, REQ, now)).toEqual([]);
  });

  it('chaque pièce manquante est nommée avec la plaque', () => {
    const r = vehicleDocumentIssues(V, [], REQ, now);
    expect(r).toEqual([
      'Véhicule AB 1234 : carte grise (VEHICLE_REGISTRATION) manquante',
      "Véhicule AB 1234 : attestation d'assurance (INSURANCE) manquante",
    ]);
  });

  it('une pièce rattachée à un AUTRE véhicule ne compte pas', () => {
    const other = good.map((d) => ({ ...d, vehicleId: 'v2' }));
    expect(vehicleDocumentIssues(V, other, REQ, now)).toHaveLength(2);
    // ni une pièce personnelle sans véhicule
    expect(vehicleDocumentIssues(V, good.map((d) => ({ ...d, vehicleId: null })), REQ, now)).toHaveLength(2);
  });

  it('refusée, expirée, sans échéance obligatoire, ou pas encore vérifiée : bloquant', () => {
    const insurance = (o: Partial<RequirementDoc>) => [doc(T.VEHICLE_REGISTRATION), doc(T.INSURANCE, { expiresAt: future, ...o })];
    expect(vehicleDocumentIssues(V, insurance({ status: S.REJECTED }), REQ, now)).toEqual([expect.stringContaining('refusée')]);
    expect(vehicleDocumentIssues(V, insurance({ expiresAt: past }), REQ, now)).toEqual([expect.stringContaining('expirée')]);
    expect(vehicleDocumentIssues(V, insurance({ expiresAt: null }), REQ, now)).toEqual([expect.stringContaining("sans date d'expiration")]);
    expect(vehicleDocumentIssues(V, insurance({ status: S.SUBMITTED }), REQ, now)).toEqual([expect.stringContaining('en attente de vérification')]);
    expect(vehicleDocumentIssues(V, insurance({ status: S.UNDER_REVIEW }), REQ, now)).toHaveLength(1);
    expect(vehicleDocumentIssues(V, insurance({ status: S.TO_COMPLETE }), REQ, now)).toHaveLength(1);
  });

  it('la carte grise n’a pas besoin de date d’expiration, l’expiration d’une carte datée compte', () => {
    expect(vehicleDocumentIssues(V, [doc(T.VEHICLE_REGISTRATION, { expiresAt: null }), good[1]], REQ, now)).toEqual([]);
    expect(vehicleDocumentIssues(V, [doc(T.VEHICLE_REGISTRATION, { expiresAt: past }), good[1]], REQ, now)).toEqual([expect.stringContaining('expirée')]);
  });

  it('un renouvellement remplace l’ancienne pièce : la meilleure compte', () => {
    const renewed = [doc(T.VEHICLE_REGISTRATION), doc(T.INSURANCE, { expiresAt: past }), doc(T.INSURANCE, { expiresAt: future }), doc(T.INSURANCE, { status: S.REJECTED, expiresAt: future })];
    expect(vehicleDocumentIssues(V, renewed, REQ, now)).toEqual([]);
    // l'ancienne seule, expirée, bloque
    expect(vehicleDocumentIssues(V, [doc(T.VEHICLE_REGISTRATION), doc(T.INSURANCE, { expiresAt: past })], REQ, now)).toHaveLength(1);
  });

  it('une assurance valable mais non vérifiée n’est pas masquée par une expirée vérifiée', () => {
    const docs = [doc(T.VEHICLE_REGISTRATION), doc(T.INSURANCE, { expiresAt: past }), doc(T.INSURANCE, { expiresAt: future, status: S.SUBMITTED })];
    expect(vehicleDocumentIssues(V, docs, REQ, now)).toEqual([expect.stringContaining('en attente de vérification')]);
  });

  it('suit la configuration du pays : contrôle technique exigé, assurance non datée admise', () => {
    const custom = { ...REQ, vehicle: [T.VEHICLE_REGISTRATION, T.TECHNICAL_INSPECTION], expiryRequired: [] };
    expect(vehicleDocumentIssues(V, good, custom, now)).toEqual([expect.stringContaining('contrôle technique (TECHNICAL_INSPECTION) manquante')]);
    const none = { ...REQ, vehicle: [] };
    expect(vehicleDocumentIssues(V, [], none, now)).toEqual([]);
  });

  it('libellés lisibles pour tous les types', () => {
    for (const t of Object.values(T)) expect(documentLabel(t).length).toBeGreaterThan(2);
  });
});
