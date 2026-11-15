import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Trip } from '@/lib/api-types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page from '@/app/app/(connecte)/conduire/trajet/[id]/modifier/page';
import { TripEdit } from '@/components/trips/TripEdit';

const trip = (over: Partial<Trip> = {}): Trip =>
  ({ id: 't1', originLabel: 'Porto-Novo', destinationLabel: 'Cotonou', departureAt: '2030-01-01T07:00:00.000Z', status: 'SCHEDULED', fareXof: 1500, seatsTotal: 3, seatsAvailable: 3, maxDetourMin: 10, notes: 'Bagages légers', preferences: {}, ...over }) as Trip;
const render = (t: Trip) => {
  const qc = new QueryClient();
  qc.setQueryData(['trip', 't1'], t);
  qc.setQueryData(['vehicles'], []);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><TripEdit id="t1" /></QueryClientProvider>);
};

describe('Modifier un trajet', () => {
  it('préremplit le formulaire d’un trajet programmé', () => {
    const html = render(trip());
    expect(html).toContain('Porto-Novo → Cotonou');
    expect(html).toContain('value="1500"');
    expect(html).toContain('Bagages légers');
    expect(html).not.toContain('Des places sont déjà réservées');
  });

  it('prévient quand des places sont réservées', () => {
    expect(render(trip({ seatsAvailable: 1 }))).toContain('Des places sont déjà réservées');
  });

  it('refuse la modification d’un trajet en cours ou terminé', () => {
    for (const status of ['IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const) {
      const html = render(trip({ status }));
      expect(html).toContain('Ce trajet ne peut plus être modifié.');
      expect(html).not.toContain('value="1500"');
    }
  });

  it('un brouillon est modifiable et le prix à définir reste vide', () => {
    const html = render(trip({ status: 'DRAFT', fareXof: null }));
    expect(html).not.toContain('Ce trajet ne peut plus être modifié.');
  });

  it('la page se rend', async () => expect(await Page({ params: Promise.resolve({ id: 't1' }) })).toBeTruthy());
});
