import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Quote, ReservationItem, Trip } from '@/lib/api-types';
import { bookingDestination } from '@/lib/reserve';

vi.mock('next/navigation', () => ({ useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { BookingDetail } from '@/components/bookings/BookingDetail';
import { BookingsList } from '@/components/bookings/BookingsList';
import { ReserveCard } from '@/components/trips/ReserveCard';
import { TripDetail } from '@/components/trips/TripDetail';

const quote = (over: Partial<Quote> = {}): Quote => ({ priceXof: 1500, seats: 1, subtotalXof: 1500, commissionXof: 150, passengerPaysXof: 1500, driverNetXof: 1350, commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentRequired: true, cancellationPolicy: { tiers: [] }, ...over });
const wrap = (el: React.ReactElement, seed?: (qc: QueryClient) => void) => {
  const qc = new QueryClient();
  seed?.(qc);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
};

describe('Après la réservation', () => {
  it('un trajet payant mène au paiement, les autres au détail', () => {
    expect(bookingDestination({ id: 'b1', status: 'AWAITING_PAYMENT' })).toBe('/app/paiement/b1');
    expect(bookingDestination({ id: 'b1', status: 'PENDING' })).toBe('/app/reservation/b1');
    expect(bookingDestination({ id: 'b1', status: 'ACCEPTED' })).toBe('/app/reservation/b1');
  });
});

describe('Carte « Réserver » (textes du mobile)', () => {
  it('trajet payant : continuer vers le paiement, Mobile Money annoncé', () => {
    const html = wrap(<ReserveCard tripId="t1" liveSeats={3} initialSeats={2} quote={quote()} onSeatsChange={() => undefined} />);
    for (const s of ['>Réserver</h2>', 'Nombre de places', 'Continuer vers le paiement', 'Tu paies par Mobile Money à l’étape suivante.', 'Où veux-tu être pris(e) en charge ? (facultatif)', 'Choisis un lieu public plutôt que ton domicile.']) expect(html).toContain(s);
  });

  it('sans paiement dans l’application : envoyer la demande', () => {
    const html = wrap(<ReserveCard tripId="t1" liveSeats={3} initialSeats={1} quote={quote({ paymentRequired: false })} onSeatsChange={() => undefined} />);
    expect(html).toContain('Envoyer la demande');
    expect(html).toContain('ta place n’est confirmée qu’à son acceptation');
  });

  it('propose au plus 4 places, et jamais plus que les places restantes', () => {
    expect(wrap(<ReserveCard tripId="t1" liveSeats={9} initialSeats={1} quote={undefined} onSeatsChange={() => undefined} />).match(/role="radio"/g)).toHaveLength(4);
    expect(wrap(<ReserveCard tripId="t1" liveSeats={2} initialSeats={1} quote={undefined} onSeatsChange={() => undefined} />).match(/role="radio"/g)).toHaveLength(2);
  });

  it('la sélection initiale est bornée aux places restantes', () => {
    const html = wrap(<ReserveCard tripId="t1" liveSeats={2} initialSeats={4} quote={undefined} onSeatsChange={() => undefined} />);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-checked="true"[^>]*>2</);
  });
});

describe('Détail d’un trajet : réservation', () => {
  const trip = (over: Partial<Trip> = {}): Trip => ({ id: 't1', driverId: 'd1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2026-11-20T06:30:00.000Z', seatsTotal: 3, seatsAvailable: 2, maxDetourMin: 5, fareXof: 1500, suggestedFareXof: 1500, notes: null, status: 'SCHEDULED', ...over });
  const render = (t: Trip, live?: { seatsAvailable: number; bookable: boolean }) =>
    wrap(<TripDetail id="t1" places="2" />, (qc) => {
      qc.setQueryData(['trip', 't1'], t);
      qc.setQueryData(['quote', 't1', 2], quote({ seats: 2 }));
      if (live) qc.setQueryData(['seats', 't1'], live);
    });

  it('propose la réservation quand le trajet est ouvert', () => {
    expect(render(trip(), { seatsAvailable: 2, bookable: true })).toContain('Continuer vers le paiement');
  });

  it('ne la propose pas quand le trajet est complet ou n’est pas publié', () => {
    expect(render(trip(), { seatsAvailable: 0, bookable: false })).not.toContain('Continuer vers le paiement');
    expect(render(trip({ status: 'DRAFT' }), { seatsAvailable: 2, bookable: true })).toContain('n’est plus disponible à la réservation');
  });
});

describe('« Payer maintenant »', () => {
  const booking = (over: Partial<ReservationItem> = {}): ReservationItem => ({
    id: 'b1', tripId: 't1', seats: 2, status: 'AWAITING_PAYMENT', pickupLabel: null, dropoffLabel: null, expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(), completedAt: null, createdAt: '2026-11-14T10:00:00Z', phase: 'UPCOMING',
    trip: { id: 't1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2026-11-20T06:30:00.000Z', status: 'SCHEDULED', fareXof: 1500 }, driver: { id: 'd1', firstName: 'Koffi' }, vehicle: null, reviewGiven: null, reviewReceived: null, ...over,
  });

  it('dans la liste, pour une réservation en attente de paiement seulement', () => {
    const list = (b: ReservationItem) => wrap(<BookingsList />, (qc) => { qc.setQueryData(['reservations'], { items: [b], total: 1, take: 50, skip: 0 }); qc.setQueryData(['payments-by-trip'], { items: [], total: 0, take: 100, skip: 0 }); });
    expect(list(booking())).toContain('href="/app/paiement/b1"');
    expect(list(booking({ status: 'ACCEPTED' }))).not.toContain('/app/paiement/');
  });

  it('dans le détail, tant que le délai n’est pas dépassé', () => {
    const detail = (b: ReservationItem) => wrap(<BookingDetail id="b1" />, (qc) => qc.setQueryData(['reservation', 'b1'], b));
    expect(detail(booking())).toContain('href="/app/paiement/b1"');
    expect(detail(booking({ expiresAt: '2026-01-01T00:00:00.000Z' }))).not.toContain('/app/paiement/');
    expect(detail(booking({ status: 'PENDING' }))).not.toContain('/app/paiement/');
  });
});
