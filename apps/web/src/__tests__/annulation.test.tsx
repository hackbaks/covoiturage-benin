import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CancellationPolicy, Quote, ReservationItem } from '@/lib/api-types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import CancelPage from '@/app/app/(connecte)/annulation/[bookingId]/page';
import { BookingDetail } from '@/components/bookings/BookingDetail';
import { CancelBooking } from '@/components/bookings/CancelBooking';
import { hoursLabel } from '@/lib/cancel';
import { formatXof } from '@/lib/format';

const policy: CancellationPolicy = { tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }] };
const quote: Quote = { priceXof: 1500, seats: 2, subtotalXof: 3000, commissionXof: 300, passengerPaysXof: 3000, driverNetXof: 2700, commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentRequired: true, cancellationPolicy: policy };
const inHours = (h: number) => new Date(Date.now() + h * 3_600_000).toISOString();
const booking = (over: Partial<ReservationItem> = {}, hours = 5): ReservationItem => ({
  id: 'b1', tripId: 't1', seats: 2, status: 'ACCEPTED', pickupLabel: null, dropoffLabel: null, expiresAt: null, completedAt: null, createdAt: '2026-11-14T10:00:00Z', phase: 'UPCOMING',
  trip: { id: 't1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: inHours(hours), status: 'SCHEDULED', fareXof: 1500 }, driver: { id: 'd1', firstName: 'Koffi' }, vehicle: null, reviewGiven: null, reviewReceived: null, ...over,
});
function render(b: ReservationItem, seed: { policy?: boolean; quote?: boolean } = { policy: true, quote: true }) {
  const qc = new QueryClient();
  qc.setQueryData(['reservation', b.id], b);
  if (seed.policy) qc.setQueryData(['cancellation-policy'], policy);
  if (seed.quote) qc.setQueryData(['quote', b.tripId, b.seats], quote);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <CancelBooking bookingId={b.id} />
    </QueryClientProvider>,
  );
}

describe('Heures restantes (tests du mobile)', () => {
  it('« 3 h 20 », minutes, ou départ imminent', () => {
    expect(hoursLabel(3 + 20 / 60)).toBe('3 h 20');
    expect(hoursLabel(1)).toBe('1 h 00');
    expect(hoursLabel(0.75)).toBe('45 min');
    expect(hoursLabel(0)).toBe('départ imminent ou dépassé');
    expect(hoursLabel(-4)).toBe('départ imminent ou dépassé');
  });
});

describe('Écran d’annulation', () => {
  it('réservation acceptée à moins de 24 h : pénalité de 10 % annoncée AVANT la confirmation, avec le barème', () => {
    const html = render(booking());
    for (const s of ['Annuler la réservation ?', 'Ce que tu récupères', 'Montant payé', 'Pénalité (10 %)', 'Tu seras remboursé(e)', 'Barème d’annulation', 'annulation gratuite', 'Confirmer l’annulation', 'Garder ma réservation']) expect(html).toContain(s);
    expect(html).toContain(formatXof(300)); // pénalité
    expect(html).toContain(formatXof(2700)); // remboursement
  });

  it('moins de 2 h : 50 % retenus', () => {
    const html = render(booking({}, 1));
    expect(html).toContain('Pénalité (50 %)');
    expect(html).toContain(formatXof(1500));
  });

  it('plus de 24 h : annulation gratuite, aucun pourcentage', () => {
    const html = render(booking({}, 48));
    expect(html).toContain('Pénalité');
    expect(html).not.toContain('Pénalité (');
  });

  it('en attente du conducteur : aucune pénalité, et pas de barème', () => {
    const html = render(booking({ status: 'PENDING' }, 1));
    expect(html).toContain('Le conducteur n’a pas encore accepté : aucune pénalité.');
    expect(html).not.toContain('Barème d’annulation');
  });

  it('en attente de paiement : rien à rembourser', () => {
    expect(render(booking({ status: 'AWAITING_PAYMENT' }))).toContain('Tu n’as encore rien payé : l’annulation est gratuite.');
  });

  it('sans paiement dans l’application, et pendant le calcul', () => {
    expect(render(booking(), { policy: true, quote: false })).toContain('Aucun paiement n’a été fait dans l’application pour cette réservation.');
    expect(render(booking(), { policy: false, quote: true })).toContain('Calcul du remboursement…');
  });

  it('annonce le départ imminent', () => {
    expect(render(booking({}, 0))).toContain('il reste départ imminent ou dépassé');
  });

  it('transmet l’identifiant de la réservation', async () => {
    const ui = (await CancelPage({ params: Promise.resolve({ bookingId: 'b3' }) })) as React.ReactElement<{ bookingId: string }>;
    expect(ui.props.bookingId).toBe('b3');
  });
});

describe('Bouton « Annuler la réservation » du détail', () => {
  const detail = (b: ReservationItem) => {
    const qc = new QueryClient();
    qc.setQueryData(['reservation', b.id], b);
    return renderToStaticMarkup(
      <QueryClientProvider client={qc}>
        <BookingDetail id={b.id} />
      </QueryClientProvider>,
    );
  };

  it('proposé tant que le trajet est à venir et la réservation active', () => {
    for (const status of ['AWAITING_PAYMENT', 'PENDING', 'ACCEPTED'] as const) expect(detail(booking({ status }))).toContain('href="/app/annulation/b1"');
  });

  it('absent pour une réservation annulée, refusée, expirée, ou un trajet passé ou en cours', () => {
    for (const status of ['CANCELLED', 'REJECTED', 'EXPIRED'] as const) expect(detail(booking({ status }))).not.toContain('/app/annulation/');
    expect(detail(booking({ trip: { ...booking().trip, status: 'IN_PROGRESS' } }))).not.toContain('/app/annulation/');
  });
});
