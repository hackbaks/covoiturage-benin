import { IdentityStatus } from '@prisma/client';
import { identityKeyPrefix, publicIdentityView, submissionBlocker } from './identity.rules';
import { purgeDate, IDENTITY_REJECTED_PURGE_DAYS } from '../privacy/retention';

describe('submissionBlocker', () => {
  it('autorise un premier dépôt et un nouveau dépôt après un refus', () => {
    expect(submissionBlocker(IdentityStatus.NONE)).toBeNull();
    expect(submissionBlocker(IdentityStatus.REJECTED)).toBeNull();
  });
  it('refuse un second dossier en attente et une identité déjà vérifiée', () => {
    expect(submissionBlocker(IdentityStatus.PENDING)).toContain('déjà en cours');
    expect(submissionBlocker(IdentityStatus.VERIFIED)).toContain('déjà vérifiée');
  });
});

describe('publicIdentityView', () => {
  it('ne révèle que le badge', () => {
    expect(publicIdentityView(IdentityStatus.VERIFIED)).toEqual({ verified: true });
    expect(publicIdentityView(IdentityStatus.PENDING)).toEqual({ verified: false });
    expect(publicIdentityView(IdentityStatus.REJECTED)).toEqual({ verified: false });
  });
});

describe('identityKeyPrefix', () => {
  it('isole le stockage de chaque utilisateur', () => {
    expect(identityKeyPrefix('u1')).toBe('identity/u1/');
    expect('identity/u10/x.jpg'.startsWith(identityKeyPrefix('u1'))).toBe(false);
  });
});

describe('purgeDate', () => {
  const now = new Date('2026-10-12T00:00:00Z');
  it('ajoute le délai configuré', () => {
    expect(purgeDate(now, 10).toISOString()).toBe('2026-10-22T00:00:00.000Z');
  });
  it('retombe sur 30 jours si le délai est invalide', () => {
    for (const bad of [0, -3, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(purgeDate(now, bad).getTime() - now.getTime()).toBe(IDENTITY_REJECTED_PURGE_DAYS * 86_400_000);
    }
  });
});
