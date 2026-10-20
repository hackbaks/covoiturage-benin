import { DocumentType, VerificationStatus } from '@prisma/client';
import { DEFAULT_DOCUMENT_REQUIREMENTS as REQ } from './document-requirements';
import { evaluateEligibility, evaluateVehicles, withVehicles } from './eligibility';

const now = new Date('2026-10-12T00:00:00Z');
const future = new Date('2027-10-12T00:00:00Z');
const past = new Date('2026-01-01T00:00:00Z');
const docs = (expiresAt: Date | null) => [
  { type: DocumentType.ID_CARD, expiresAt, status: VerificationStatus.VERIFIED },
  { type: DocumentType.DRIVING_LICENSE, expiresAt, status: VerificationStatus.VERIFIED },
];
const ok = { verificationStatus: VerificationStatus.VERIFIED, suspended: false, vehicleCount: 1 };

describe('evaluateEligibility', () => {
  it('accepte un conducteur vérifié avec pièces valides et un véhicule', () => {
    expect(evaluateEligibility({ ...ok, documents: docs(future) }, now)).toEqual({ eligible: true, reasons: [] });
  });

  it('accepte une pièce sans date d’expiration', () => {
    expect(evaluateEligibility({ ...ok, documents: docs(null) }, now).eligible).toBe(true);
  });

  it('refuse si le dossier n’est pas vérifié', () => {
    const r = evaluateEligibility(
      { ...ok, verificationStatus: VerificationStatus.UNDER_REVIEW, documents: docs(future) },
      now,
    );
    expect(r.eligible).toBe(false);
  });

  it('refuse une pièce expirée', () => {
    const r = evaluateEligibility({ ...ok, documents: docs(past) }, now);
    expect(r.eligible).toBe(false);
    expect(r.reasons.join()).toContain('DRIVING_LICENSE');
  });

  it('refuse une pièce rejetée', () => {
    const rejected = docs(future).map((d) => ({ ...d, status: VerificationStatus.REJECTED }));
    expect(evaluateEligibility({ ...ok, documents: rejected }, now).eligible).toBe(false);
  });

  it('refuse sans véhicule ou si suspendu', () => {
    expect(evaluateEligibility({ ...ok, vehicleCount: 0, documents: docs(future) }, now).eligible).toBe(false);
    expect(evaluateEligibility({ ...ok, suspended: true, documents: docs(future) }, now).eligible).toBe(false);
  });
});

describe('evaluateEligibility : véhicules actifs', () => {
  it('un conducteur sans véhicule actif n’est pas éligible', () => {
    const res = evaluateEligibility({
      verificationStatus: 'VERIFIED',
      suspended: false,
      vehicleCount: 0,
      documents: [],
    });
    expect(res.reasons).toContain('Aucun véhicule enregistré');
  });
});

describe('évaluation par véhicule', () => {
  const v1 = { id: 'v1', plate: 'AB 1', active: true };
  const v2 = { id: 'v2', plate: 'CD 2', active: true };
  const vdocs = (vehicleId: string, insurance: Date | null = future) => [
    { type: DocumentType.VEHICLE_REGISTRATION, expiresAt: null, status: VerificationStatus.VERIFIED, vehicleId },
    { type: DocumentType.INSURANCE, expiresAt: insurance, status: VerificationStatus.VERIFIED, vehicleId },
  ];
  const base = { eligible: true, reasons: [] as string[] };

  it('un véhicule en règle est publiable', () => {
    expect(evaluateVehicles([v1], vdocs('v1'), REQ, now)).toEqual([{ vehicleId: 'v1', plate: 'AB 1', publishable: true, reasons: [] }]);
  });

  it('ignore les véhicules désactivés (refusés ailleurs avec leur propre message)', () => {
    expect(evaluateVehicles([{ ...v1, active: false }], [], REQ, now)).toEqual([]);
  });

  it('un conducteur avec un seul véhicule sans pièces n’est plus éligible, raisons à l’appui', () => {
    const res = withVehicles(base, evaluateVehicles([v1], [], REQ, now));
    expect(res.eligible).toBe(false);
    expect(res.reasons).toHaveLength(2);
    expect(res.reasons.join()).toContain('INSURANCE');
    expect(res.vehicles[0].publishable).toBe(false);
  });

  it('un véhicule en règle suffit : le défaut d’un autre n’empêche pas de publier, mais reste visible', () => {
    const res = withVehicles(base, evaluateVehicles([v1, v2], vdocs('v1'), REQ, now));
    expect(res.eligible).toBe(true);
    expect(res.reasons).toEqual([]);
    expect(res.vehicles.map((v) => v.publishable)).toEqual([true, false]);
  });

  it('l’assurance expirée d’un véhicule le bloque', () => {
    expect(withVehicles(base, evaluateVehicles([v1], vdocs('v1', past), REQ, now)).eligible).toBe(false);
  });

  it('ne rend jamais éligible un conducteur qui ne l’est pas déjà', () => {
    const notOk = { eligible: false, reasons: ['Dossier non vérifié'] };
    expect(withVehicles(notOk, evaluateVehicles([v1], vdocs('v1'), REQ, now)).eligible).toBe(false);
    expect(withVehicles(notOk, []).reasons).toEqual(['Dossier non vérifié']);
  });

  it('suit la liste des pièces personnelles configurée', () => {
    const passportOnly = [{ type: DocumentType.PASSPORT, expiresAt: future, status: VerificationStatus.VERIFIED }];
    expect(evaluateEligibility({ ...ok, documents: passportOnly }, now).eligible).toBe(false);
    expect(evaluateEligibility({ ...ok, documents: passportOnly }, now, [DocumentType.PASSPORT]).eligible).toBe(true);
  });
});
