import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SavedSearch } from '@/lib/api-types';
import { parseResultsQuery, replayQuery, resultsQuery } from '@/lib/results-params';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { SearchForm } from '@/components/search/SearchForm';

const A = { label: 'Cotonou', location: { lat: 6.37, lng: 2.39 } };
const B = { label: 'Porto-Novo', location: { lat: 6.49, lng: 2.62 } };
const D = new Date('2026-11-20T06:30:00.000Z');
const q = (u: URLSearchParams) => Object.fromEntries(u.entries());

describe('Adresse de la page de résultats (mêmes noms que le mobile)', () => {
  it('aller-retour sans perte', () => {
    const parsed = parseResultsQuery(q(resultsQuery({ origin: A, destination: B, departAt: D, seats: 2 })));
    expect(parsed).toMatchObject({ oLabel: 'Cotonou', dLabel: 'Porto-Novo', origin: { lat: 6.37, lng: 2.39 }, destination: { lat: 6.49, lng: 2.62 }, seats: 2 });
    expect(parsed?.departAt.toISOString()).toBe(D.toISOString());
  });

  it('refuse une adresse incomplète ou falsifiée', () => {
    const ok = q(resultsQuery({ origin: A, destination: B, departAt: D, seats: 1 }));
    expect(parseResultsQuery({ ...ok, oLat: undefined })).toBeNull();
    expect(parseResultsQuery({ ...ok, oLat: 'abc' })).toBeNull();
    expect(parseResultsQuery({ ...ok, oLat: '91' })).toBeNull();
    expect(parseResultsQuery({ ...ok, dLng: '181' })).toBeNull();
    expect(parseResultsQuery({ ...ok, at: 'demain' })).toBeNull();
    expect(parseResultsQuery({ ...ok, at: undefined })).toBeNull();
    expect(parseResultsQuery({})).toBeNull();
  });

  it('borne le nombre de places à 1–4 et les libellés à 120 caractères', () => {
    const ok = q(resultsQuery({ origin: A, destination: B, departAt: D, seats: 1 }));
    expect(parseResultsQuery({ ...ok, seats: '9' })?.seats).toBe(4);
    expect(parseResultsQuery({ ...ok, seats: '0' })?.seats).toBe(1);
    expect(parseResultsQuery({ ...ok, seats: 'x' })?.seats).toBe(1);
    expect(parseResultsQuery({ ...ok, oLabel: 'x'.repeat(500) })?.oLabel).toHaveLength(120);
    expect(parseResultsQuery({ ...ok, oLabel: '' })?.oLabel).toBe('Départ');
  });
});

describe('Relancer une recherche sauvegardée', () => {
  const saved = (departAt?: string): SavedSearch => ({ id: 's1', name: null, createdAt: '2026-11-01T00:00:00Z', criteria: { origin: A.location, destination: B.location, originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departAt, seats: 2, radiusM: 3000, alerts: true, filters: {} } });
  const now = new Date('2026-11-14T10:00:00.000Z');

  it('garde une date à venir', () => {
    expect(replayQuery(saved('2026-11-20T06:30:00.000Z'), now).get('at')).toBe('2026-11-20T06:30:00.000Z');
  });

  it('remplace une date passée ou absente par le prochain créneau (dans plus d’une heure)', () => {
    for (const s of [saved('2026-11-01T06:30:00.000Z'), saved(undefined)]) {
      const at = new Date(replayQuery(s, now).get('at')!);
      expect(at.getTime()).toBeGreaterThanOrEqual(now.getTime() + 60 * 60_000);
    }
  });

  it('reprend les libellés et le nombre de places', () => {
    const u = replayQuery(saved(), now);
    expect([u.get('oLabel'), u.get('dLabel'), u.get('seats')]).toEqual(['Cotonou', 'Porto-Novo', '2']);
  });
});

describe('Écran de recherche', () => {
  const render = (saved?: SavedSearch[]) => {
    const qc = new QueryClient();
    if (saved) qc.setQueryData(['saved-searches'], saved);
    return renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <SearchForm />
      </QueryClientProvider>,
    );
  };

  it('propose départ, destination, date, places, et garde « Chercher » désactivé sans lieux', () => {
    const html = render();
    for (const s of ['>Départ</label>', '>Destination</label>', 'Départ souhaité', 'Nombre de places', 'Choisis un lieu de départ et une destination dans les suggestions.']) expect(html).toContain(s);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Chercher/);
    expect(html.match(/role="radio"/g)).toHaveLength(4);
    expect(html.match(/Utiliser ma position/g)).toHaveLength(1); // le départ seulement
  });

  it('liste les recherches sauvegardées avec relancer et supprimer', () => {
    const html = render([{ id: 's1', name: null, createdAt: '', criteria: { origin: A.location, destination: B.location, originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', seats: 2, radiusM: 3000, alerts: true, filters: {} } }]);
    for (const s of ['Recherches sauvegardées', 'Cotonou → Porto-Novo', '2 places · alertes activées', 'Relancer', 'Supprimer']) expect(html).toContain(s);
  });
});
