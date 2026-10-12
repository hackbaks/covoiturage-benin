import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { LEGAL_VERSIONS } from './legal.constants';
import { LegalGuard, RequireLegal } from './legal.guard';
import { AcceptanceRow, computeStatus, missingDocuments } from './legal.service';

const at = new Date('2026-10-12T10:00:00Z');
const row = (document: AcceptanceRow['document'], version = LEGAL_VERSIONS[document]): AcceptanceRow => ({ document, version, acceptedAt: at });

describe('état d’acceptation', () => {
  it('personne n’a rien accepté : aucun usage possible', () => {
    const s = computeStatus([]);
    expect(s.memberUpToDate).toBe(false);
    expect(s.driverUpToDate).toBe(false);
    expect(s.documents.every((d) => !d.accepted)).toBe(true);
  });

  it('conditions et confidentialité suffisent à un passager, pas à un conducteur', () => {
    const s = computeStatus([row('TERMS'), row('PRIVACY')]);
    expect(s.memberUpToDate).toBe(true);
    expect(s.driverUpToDate).toBe(false);
    expect(missingDocuments(s, ['TERMS', 'PRIVACY', 'DRIVER_CHARTER'])).toEqual(['DRIVER_CHARTER']);
  });

  it('un conducteur doit avoir les trois textes', () => {
    expect(computeStatus([row('TERMS'), row('PRIVACY'), row('DRIVER_CHARTER')]).driverUpToDate).toBe(true);
  });

  it('l’acceptation d’une ancienne version ne compte pas', () => {
    const s = computeStatus([row('TERMS', '0.9'), row('PRIVACY')]);
    expect(s.memberUpToDate).toBe(false);
    expect(missingDocuments(s, ['TERMS', 'PRIVACY'])).toEqual(['TERMS']);
  });
});

describe('LegalGuard', () => {
  const ctx = (handler: () => void, user?: { id: string }) =>
    ({ getHandler: () => handler, switchToHttp: () => ({ getRequest: () => ({ user }) }) }) as unknown as ExecutionContext;
  const make = (enforced: boolean, accepted: AcceptanceRow[]) =>
    new LegalGuard(
      new Reflector(),
      { missing: async (_: string, required: any) => missingDocuments(computeStatus(accepted), required) } as never,
      { get: () => enforced } as never,
    );

  class Route {
    @RequireLegal('TERMS', 'PRIVACY') guarded() {}
    open() {}
  }
  const guarded = Route.prototype.guarded;

  it('ne fait rien quand l’exigence est désactivée (développement)', async () => {
    await expect(make(false, []).canActivate(ctx(guarded, { id: 'u1' }))).resolves.toBe(true);
  });

  it('laisse passer une route sans exigence', async () => {
    await expect(make(true, []).canActivate(ctx(Route.prototype.open, { id: 'u1' }))).resolves.toBe(true);
  });

  it('bloque avec le code et la liste des textes manquants', async () => {
    const err = await make(true, [row('TERMS')]).canActivate(ctx(guarded, { id: 'u1' })).catch((e) => e);
    expect(err).toBeInstanceOf(ForbiddenException);
    expect(err.getResponse()).toMatchObject({ code: 'LEGAL_ACCEPTANCE_REQUIRED', documents: ['PRIVACY'] });
  });

  it('laisse passer une fois tout accepté', async () => {
    await expect(make(true, [row('TERMS'), row('PRIVACY')]).canActivate(ctx(guarded, { id: 'u1' }))).resolves.toBe(true);
  });

  it('refuse sans utilisateur authentifié', async () => {
    await expect(make(true, []).canActivate(ctx(guarded))).resolves.toBe(false);
  });
});
