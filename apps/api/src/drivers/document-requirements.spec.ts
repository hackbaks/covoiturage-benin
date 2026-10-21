import { DocumentType as T, VerificationStatus as S } from '@prisma/client';
import { DEFAULT_DOCUMENT_REQUIREMENTS as REQ, RequirementDoc, documentLabel, documentStateOf, pickDocumentRequirements, vehicleDocumentIssues, vehicleDocumentProblems } from './document-requirements';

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

describe('vehicleDocumentProblems (structure derrière les messages)', () => {
  const created = new Date('2026-09-01T00:00:00Z');
  it('un véhicule en règle n’a aucun défaut', () => {
    expect(vehicleDocumentProblems(V, good, REQ, now)).toEqual([]);
  });
  it('type et nature de chaque défaut, avec la date depuis laquelle il existe', () => {
    const docs = [
      doc(T.VEHICLE_REGISTRATION, { status: S.REJECTED, createdAt: created } as never),
      doc(T.INSURANCE, { expiresAt: past, createdAt: created } as never),
    ];
    expect(vehicleDocumentProblems(V, docs, REQ, now)).toEqual([
      { type: T.VEHICLE_REGISTRATION, kind: 'REJECTED', since: created },
      { type: T.INSURANCE, kind: 'EXPIRED', since: past },
    ]);
    expect(vehicleDocumentProblems(V, [], REQ, now)).toEqual([
      { type: T.VEHICLE_REGISTRATION, kind: 'MISSING', since: null },
      { type: T.INSURANCE, kind: 'MISSING', since: null },
    ]);
  });
  it('en attente et sans date : états publiés PENDING et MISSING', () => {
    const docs = [doc(T.VEHICLE_REGISTRATION, { status: S.SUBMITTED }), doc(T.INSURANCE, { expiresAt: null })];
    const kinds = vehicleDocumentProblems(V, docs, REQ, now).map((p) => [p.type, p.kind, documentStateOf(p.kind)]);
    expect(kinds).toEqual([
      [T.VEHICLE_REGISTRATION, 'PENDING', 'PENDING'],
      [T.INSURANCE, 'NO_EXPIRY', 'MISSING'],
    ]);
  });
  it('les messages en français sont ceux de vehicleDocumentIssues (une seule règle)', () => {
    const docs = [doc(T.VEHICLE_REGISTRATION, { status: S.SUBMITTED }), doc(T.INSURANCE, { expiresAt: past })];
    expect(vehicleDocumentIssues(V, docs, REQ, now)).toHaveLength(vehicleDocumentProblems(V, docs, REQ, now).length);
  });
});

describe('pickDocumentRequirements', () => {
  it('ne publie que les quatre champs de la politique', () => {
    const stored = { ...REQ, version: 4, secret: 'x' } as never;
    expect(pickDocumentRequirements(stored)).toEqual({ version: 4, driver: REQ.driver, vehicle: REQ.vehicle, expiryRequired: REQ.expiryRequired });
  });
});
