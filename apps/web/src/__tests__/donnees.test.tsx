import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Confirm } from '@/components/ui/Confirm';
import type { Me } from '@/lib/api-types';
import { ApiError } from '@/lib/errors';
import { needsOnboarding } from '@/lib/queries';
import { makeQueryClient } from '@/lib/query-client';

const me = (over: Partial<Me> = {}): Me => ({ id: 'u1', phone: '+2290197000000', firstName: 'Awa', lastName: null, district: null, photoKey: null, consentAt: '2026-11-01T00:00:00Z', createdAt: '2026-11-01T00:00:00Z', ...over });

describe('Première prise de contact', () => {
  it('est requise sans prénom, sans consentement ou si les textes ne sont plus à jour', () => {
    expect(needsOnboarding(null)).toBe(false);
    expect(needsOnboarding(undefined)).toBe(false);
    expect(needsOnboarding(me())).toBe(false);
    expect(needsOnboarding(me({ firstName: null }))).toBe(true);
    expect(needsOnboarding(me({ firstName: '' }))).toBe(true);
    expect(needsOnboarding(me({ consentAt: null }))).toBe(true);
    expect(needsOnboarding(me({ legal: { documents: [], memberUpToDate: false, driverUpToDate: true } }))).toBe(true);
    expect(needsOnboarding(me({ legal: { documents: [], memberUpToDate: true, driverUpToDate: false } }))).toBe(false);
  });
});

describe('Cache de données', () => {
  const retry = makeQueryClient().getDefaultOptions().queries!.retry as (count: number, error: unknown) => boolean;

  it('ne rejoue jamais une réponse 4xx, et au plus deux fois une panne réseau ou un 5xx', () => {
    expect(retry(0, new ApiError(404, 'x'))).toBe(false);
    expect(retry(0, new ApiError(401, 'x'))).toBe(false);
    expect(retry(0, new ApiError(0, 'réseau'))).toBe(true);
    expect(retry(1, new ApiError(503, 'x'))).toBe(true);
    expect(retry(2, new ApiError(503, 'x'))).toBe(false);
    expect(retry(0, new Error('inconnue'))).toBe(false);
  });

  it('garde 30 s de fraîcheur et ne rejoue pas les actions', () => {
    const o = makeQueryClient().getDefaultOptions();
    expect(o.queries?.staleTime).toBe(30_000);
    expect(o.mutations?.retry).toBe(false);
  });
});

describe('Boîte de confirmation', () => {
  it('annonce son titre, propose annuler et confirmer', () => {
    const html = renderToStaticMarkup(
      <Confirm open={false} title="Supprimer mon compte ?" confirmLabel="Supprimer définitivement" danger onConfirm={() => undefined} onCancel={() => undefined}>
        Tes données sont effacées.
      </Confirm>,
    );
    expect(html).toContain('<dialog');
    expect(html).toContain('aria-labelledby="ui-dialog-title"');
    expect(html).toContain('Supprimer mon compte ?');
    expect(html).toContain('Annuler');
    expect(html).toContain('ui-button--danger');
    expect(html).not.toContain(' open');
  });
});
