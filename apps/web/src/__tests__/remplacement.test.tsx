import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ReplacementOffer } from '@/lib/api-types';
import { formatXof } from '@/lib/format';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page from '@/app/app/(connecte)/remplacement/[bookingId]/page';
import { Replacement } from '@/components/bookings/Replacement';

const offer = (over: Partial<ReplacementOffer> = {}): ReplacementOffer => ({ id: 'o1', tripId: 't9', status: 'OFFERED', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2030-01-01T07:00:00.000Z', seatsAvailable: 2, fareXof: 1500, driverFirstName: 'Koffi', driverRating: 4.5, ...over });
const render = (offers: ReplacementOffer[]) => {
  const qc = new QueryClient();
  qc.setQueryData(['alternatives', 'b1'], offers);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><Replacement bookingId="b1" /></QueryClientProvider>);
};

describe('Trajet de remplacement', () => {
  it('annonce l’annulation et propose les offres avec le prix, sans supplément caché', () => {
    const html = render([offer(), offer({ id: 'o2', seatsAvailable: 0 })]);
    for (const s of ['Trajet annulé', 'Le conducteur a annulé ce trajet.', '2 propositions', 'Cotonou → Porto-Novo', 'Koffi', formatXof(1500), 'Aucun supplément n’est prélevé sans ton accord.', '2 places restantes', '0 place restante', 'Accepter ce trajet', 'Demander le remboursement']) expect(html).toContain(s);
    expect(html.match(/disabled/g)?.length ?? 0).toBeGreaterThanOrEqual(1); // offre complète non acceptable
  });

  it('sans alternative : propose le remboursement intégral', () => {
    const html = render([]);
    expect(html).toContain('Aucune alternative trouvée');
    expect(html).toContain('remboursement intégral');
  });

  it('contacter le support ouvre un signalement de litige sur la réservation', () => {
    expect(render([])).toContain('href="/app/incidents/nouveau?bookingId=b1&amp;category=BOOKING_DISPUTE"');
  });

  it('chaque lien mène à une page qui existe', () => {
    for (const href of [...render([offer()]).matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1])) expect(pageExists(href), href).toBe(true);
  });

  it('la page se rend', async () => expect(await Page({ params: Promise.resolve({ bookingId: 'b1' }) })).toBeTruthy());
});
