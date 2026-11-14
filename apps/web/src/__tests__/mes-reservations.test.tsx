import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { HistoryItem, Page, ReservationItem } from '@/lib/api-types';
import { formatXof } from '@/lib/format';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { BookingsList } from '@/components/bookings/BookingsList';

const item = (over: Partial<ReservationItem> = {}): ReservationItem => ({
  id: 'b1', tripId: 't1', seats: 2, status: 'ACCEPTED', pickupLabel: null, dropoffLabel: null, expiresAt: null, completedAt: null, createdAt: '2026-11-14T10:00:00Z', phase: 'UPCOMING',
  trip: { id: 't1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2026-11-20T06:30:00.000Z', status: 'SCHEDULED', fareXof: 1500 },
  driver: { id: 'd1', firstName: 'Koffi' }, vehicle: null, reviewGiven: null, reviewReceived: null, ...over,
});
const page = (items: ReservationItem[]): Page<ReservationItem> => ({ items, total: items.length, take: 50, skip: 0 }) as Page<ReservationItem>;
const render = (items?: ReservationItem[], payments: HistoryItem[] = []) => {
  const qc = new QueryClient();
  if (items) qc.setQueryData(['reservations'], page(items));
  qc.setQueryData(['payments-by-trip'], { items: payments, total: payments.length, take: 100, skip: 0 });
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <BookingsList />
    </QueryClientProvider>,
  );
};

describe('Mes réservations', () => {
  it('annonce le chargement, propose les trois onglets et un bouton d’actualisation', () => {
    const html = render();
    expect(html).toContain('Mes réservations');
    for (const s of ['À venir', 'Terminées', 'Annulées', 'Actualiser']) expect(html).toContain(s);
    expect(html).toContain('role="status"');
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
  });

  it('liste les réservations à venir avec un lien vers leur détail', () => {
    const html = render([item(), item({ id: 'b2', status: 'CANCELLED' }), item({ id: 'b3', phase: 'PAST', status: 'ACCEPTED' })]);
    expect(html).toContain('href="/app/reservation/b1"');
    expect(html).not.toContain('href="/app/reservation/b2"'); // annulée : autre onglet
    expect(html).not.toContain('href="/app/reservation/b3"'); // terminée : autre onglet
    expect(html).toContain('Cotonou → Porto-Novo');
    expect(html).toContain('Koffi');
    expect(html).toContain(`prix : ${formatXof(3000)}`);
  });

  it('affiche le montant payé quand l’historique le connaît', () => {
    const paid = [{ type: 'PAYMENT', status: 'HELD', tripId: 't1', amountXof: 3000, id: 'p1', paymentId: 'p1', at: '', route: '' }] as HistoryItem[];
    expect(render([item()], paid)).toContain(`payé : ${formatXof(3000)}`);
  });

  it('réservation en attente de paiement : compte à rebours ou délai dépassé', () => {
    const soon = render([item({ status: 'AWAITING_PAYMENT', expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() })]);
    expect(soon).toContain('Paiement à faire dans');
    expect(render([item({ status: 'AWAITING_PAYMENT', expiresAt: '2026-01-01T00:00:00.000Z' })])).toContain('Délai de paiement dépassé');
  });

  it('état vide : propose de chercher un trajet', () => {
    const html = render([]);
    expect(html).toContain('Aucune réservation');
    expect(html).toContain('Cherche un trajet et réserve une place.');
    expect(html).toContain('href="/app/recherche"');
  });

  it('chaque lien de la liste mène à une page qui existe', async () => {
    const { existsSync } = await import('node:fs');
    const path = await import('node:path');
    const hrefs = [...render([item()]).matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1]);
    for (const href of hrefs) {
      const parts = href.replace('/app/', '').split('/');
      const dir = path.resolve(__dirname, '../app/app/(connecte)');
      const direct = existsSync(path.join(dir, ...parts, 'page.tsx'));
      const dynamic = existsSync(path.join(dir, ...parts.slice(0, -1), '[id]', 'page.tsx'));
      expect(direct || dynamic, href).toBe(true);
    }
  });
});
