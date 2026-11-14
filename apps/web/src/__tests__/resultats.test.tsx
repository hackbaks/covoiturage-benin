import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SearchResponse, SearchResult } from '@/lib/api-types';
import { EMPTY_FILTERS } from '@/lib/search';
import { resultsQuery } from '@/lib/results-params';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import ResultsPage from '@/app/app/(connecte)/resultats/page';
import { ResultsView } from '@/components/search/ResultsView';
import { SearchFilters } from '@/components/search/SearchFilters';

const A = { label: 'Cotonou', location: { lat: 6.37, lng: 2.39 } };
const B = { label: 'Porto-Novo', location: { lat: 6.49, lng: 2.62 } };
const D = new Date('2026-11-20T06:30:00.000Z');
const query = (seats = 1) => Object.fromEntries(resultsQuery({ origin: A, destination: B, departAt: D, seats }).entries());
const result = (id: string): SearchResult => ({
  tripId: id, score: 80, factors: [], detourMin: 3, departureAt: '2026-11-20T06:30:00.000Z', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: A.location, destination: B.location,
  seatsAvailable: 2, fareXof: 1000, driver: { id: 'd', firstName: 'Koffi', verified: true, rating: 4.5, ratingCount: 3 }, vehicle: null,
});

function render(el: React.ReactElement, seed?: (qc: QueryClient) => void) {
  const qc = new QueryClient();
  seed?.(qc);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
}

describe('Page des résultats', () => {
  it('signale une recherche incomplète ou falsifiée et propose d’en refaire une', () => {
    const html = render(<ResultsView query={{ oLat: 'abc' }} />);
    expect(html).toContain('Cette recherche est incomplète ou n’est plus valide.');
    expect(html).toContain('href="/app/recherche"');
  });

  it('annonce le chargement d’une recherche valide', () => {
    const html = render(<ResultsView query={query()} />);
    expect(html).toContain('Cotonou → Porto-Novo');
    expect(html).toContain('role="status"');
    expect(html).toContain('Sauvegarder cette recherche');
  });

  it('ne garde que la première valeur d’un paramètre répété', async () => {
    const ui = await ResultsPage({ searchParams: Promise.resolve({ ...query(), at: [D.toISOString(), 'pirate'], seats: ['2', '4'] }) });
    expect((ui as React.ReactElement<{ query: Record<string, string> }>).props.query).toMatchObject({ at: D.toISOString(), seats: '2' });
  });
});

describe('Tri et filtres (textes du mobile)', () => {
  it('propose les trois tris, la sélection courante et le bouton de filtres', () => {
    const html = renderToStaticMarkup(<SearchFilters value={{ ...EMPTY_FILTERS, sort: 'price' }} onApply={() => undefined} />);
    for (const s of ['Trier par', 'Meilleure compatibilité', 'Prix', 'Heure', 'Filtres']) expect(html).toContain(s);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('Appliquer les filtres'); // repliés par défaut
  });

  it('compte les filtres actifs', () => {
    expect(renderToStaticMarkup(<SearchFilters value={{ ...EMPTY_FILTERS, verifiedOnly: true, minRating: 4, maxFare: '2000' }} onApply={() => undefined} />)).toContain('Filtres (3)');
  });
});

describe('Résultats en cache', () => {
  it('liste les trajets avec un lien vers le détail portant le nombre de places', () => {
    const data: SearchResponse = { results: [result('t1'), result('t2')], canCreateAlert: true };
    const html = render(<ResultsView query={query(2)} />, (qc) => {
      const input = { origin: A.location, destination: B.location };
      // clé identique à celle de l'écran : valeurs sérialisables, fenêtre 60, filtres vides
      qc.setQueryData(['search', input.origin, input.destination, D.toISOString(), 2, 60, {}], data);
    });
    expect(html).toContain('Trajets proposés');
    expect(html).toContain('href="/app/trajet/t1?places=2"');
    expect(html).toContain('href="/app/trajet/t2?places=2"');
    expect(html).toContain('Élargir l’horaire (± 4 h)');
  });

  it('propose d’être prévenu quand il n’y a aucun trajet', () => {
    const html = render(<ResultsView query={query()} />, (qc) => qc.setQueryData(['search', A.location, B.location, D.toISOString(), 1, 60, {}], { results: [], canCreateAlert: true }));
    for (const s of ['Aucun trajet pour le moment', 'Prévenez-moi si un trajet apparaît', 'Élargir l’horaire (± 4 h)']) expect(html).toContain(s);
  });
});
