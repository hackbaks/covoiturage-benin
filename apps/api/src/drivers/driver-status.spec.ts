import { VerificationStatus as S } from '@prisma/client';
import { DRIVER_STATUSES, DriverStatusInput, driverStatusOf } from './driver-status';

const base: DriverStatusInput = { verificationStatus: S.SUBMITTED, suspended: false, suspendedFor: null, personalDocumentCount: 0 };
const of = (o: Partial<DriverStatusInput>) => driverStatusOf({ ...base, ...o });

describe('driverStatusOf', () => {
  it('brouillon : dossier ouvert sans aucune pièce personnelle', () => {
    expect(of({})).toEqual({ status: 'DRAFT', complementsRequested: false });
  });

  it('en examen : pièces déposées, en cours d’examen ou compléments demandés', () => {
    expect(of({ personalDocumentCount: 2 }).status).toBe('PENDING_REVIEW');
    expect(of({ verificationStatus: S.UNDER_REVIEW }).status).toBe('PENDING_REVIEW');
    expect(of({ verificationStatus: S.TO_COMPLETE })).toEqual({ status: 'PENDING_REVIEW', complementsRequested: true });
  });

  it('approuvé, refusé', () => {
    expect(of({ verificationStatus: S.VERIFIED, personalDocumentCount: 2 }).status).toBe('APPROVED');
    expect(of({ verificationStatus: S.REJECTED }).status).toBe('REJECTED');
  });

  it('suspendu par un administrateur, expiré par pièce échue : la suspension prime sur le dossier', () => {
    expect(of({ verificationStatus: S.VERIFIED, suspended: true, suspendedFor: 'ADMIN' }).status).toBe('SUSPENDED');
    expect(of({ verificationStatus: S.VERIFIED, suspended: true, suspendedFor: null }).status).toBe('SUSPENDED');
    expect(of({ verificationStatus: S.TO_COMPLETE, suspended: true, suspendedFor: 'DOCUMENT_EXPIRED' })).toEqual({ status: 'EXPIRED', complementsRequested: true });
    expect(of({ verificationStatus: S.REJECTED, suspended: true, suspendedFor: 'ADMIN' }).status).toBe('SUSPENDED');
  });

  it('couvre toutes les combinaisons avec un statut du cahier des charges', () => {
    for (const verificationStatus of Object.values(S)) {
      for (const suspended of [false, true]) {
        for (const suspendedFor of [null, 'ADMIN', 'DOCUMENT_EXPIRED'] as const) {
          for (const personalDocumentCount of [0, 3]) {
            expect(DRIVER_STATUSES).toContain(of({ verificationStatus, suspended, suspendedFor, personalDocumentCount }).status);
          }
        }
      }
    }
  });
});
