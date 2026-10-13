import { DocumentType, VerificationStatus } from '@prisma/client';
import { evaluateEligibility } from './eligibility';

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
