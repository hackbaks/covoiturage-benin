import { readFileSync } from 'node:fs';
import path from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { pageExists } from './helpers/page-exists';
import type { DriverTripItem } from '@/lib/api-types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page from '@/app/app/(connecte)/conduire/trajets/page';
import { DriverTrips } from '@/components/driver/DriverTrips';
import { grossEstimate, visibleTrips } from '@/lib/my-trips';
import { formatXof } from '@/lib/format';

const trip = (over: Partial<DriverTripItem> = {}): DriverTripItem =>
  ({ id: 't1', originLabel: 'Porto-Novo', destinationLabel: 'Cotonou', departureAt: '2030-01-01T07:00:00.000Z', status: 'SCHEDULED', fareXof: 1500, seatsTotal: 3, seatsAvailable: 1, seatsBooked: 2, full: false, ...over }) as DriverTripItem;

const render = (items?: DriverTripItem[]) => {
  const qc = new QueryClient();
  if (items) qc.setQueryData(['driver-trips', 'upcoming'], { items, total: items.length, take: 20, skip: 0 });
  return renderToStaticMarkup(<QueryClientProvider client={qc}><DriverTrips /></QueryClientProvider>);
};

describe('Mes trajets (conducteur)', () => {
  it('liste les trajets à venir avec ouverture et suppression, sans brouillon', () => {
    const html = render([trip(), trip({ id: 'd1', status: 'DRAFT' })]);
    for (const s of ['Mes trajets', 'À venir', 'Passés', 'Brouillons', 'Porto-Novo → Cotonou', '2/3 place(s) réservée(s)', 'href="/app/conduire/trajet/t1"', 'Supprimer']) expect(html).toContain(s);
    expect(html).not.toContain('href="/app/conduire/trajet/d1"');
    expect(html.match(/Porto-Novo → Cotonou/g)).toHaveLength(1);
  });

  it('sans trajet : état vide', () => {
    expect(render([])).toContain('Aucun trajet à venir');
  });

  it('chaque lien mène à une page qui existe', () => {
    for (const href of [...render([trip()]).matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1])) {
      expect(pageExists(href), href).toBe(true);
    }
  });

  it('la page se rend', () => expect(Page()).toBeTruthy());
});

describe('Revenu brut estimé', () => {
  it('seulement pour un trajet terminé avec prix et places réservées', () => {
    expect(grossEstimate(trip({ status: 'COMPLETED' }))).toBe(3000);
    expect(grossEstimate(trip({ status: 'COMPLETED', fareXof: null }))).toBeNull();
    expect(grossEstimate(trip({ status: 'COMPLETED', seatsBooked: 0 }))).toBeNull();
    expect(grossEstimate(trip())).toBeNull();
    expect(formatXof(3000)).toBeTruthy();
  });

  it('même formule que le mobile', () => {
    expect(readFileSync(path.resolve(__dirname, '../../../mobile/app/driver/trips.tsx'), 'utf8')).toContain("t.status === 'COMPLETED' && t.fareXof !== null && t.seatsBooked ? t.seatsBooked * t.fareXof : null");
  });

  it('les brouillons ne sont visibles que dans leur onglet', () => {
    const items = [trip(), trip({ id: 'd', status: 'DRAFT' })];
    expect(visibleTrips(items, 'upcoming')).toHaveLength(1);
    expect(visibleTrips(items, 'drafts')).toHaveLength(2);
  });
});

describe('Lien de modification', () => {
  it('Modifier pour un brouillon et un trajet programmé à venir', () => {
    const html = render([trip(), trip({ id: 'en-cours', status: 'IN_PROGRESS' })]);
    expect(html).toContain('href="/app/conduire/trajet/t1/modifier"');
    expect(html).not.toContain('href="/app/conduire/trajet/en-cours/modifier"');
  });
});

describe('Lien de publication', () => {
  it('propose « Proposer un trajet »', () => expect(render([])).toContain('href="/app/conduire/trajets/nouveau"'));
});
