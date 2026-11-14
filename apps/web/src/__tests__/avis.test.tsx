import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ReservationItem } from '@/lib/api-types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ back: vi.fn(), push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import ReviewPage from '@/app/app/(connecte)/avis/[bookingId]/page';
import { BookingDetail } from '@/components/bookings/BookingDetail';
import { ReviewForm } from '@/components/bookings/ReviewForm';
import { criteriaFor, reviewInput } from '@/lib/review';

const booking = (over: Partial<ReservationItem> = {}): ReservationItem => ({
  id: 'b1', tripId: 't1', seats: 1, status: 'ACCEPTED', pickupLabel: null, dropoffLabel: null, expiresAt: null, completedAt: '2026-11-20T08:00:00Z', createdAt: '2026-11-14T10:00:00Z', phase: 'PAST',
  trip: { id: 't1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2026-11-20T06:30:00.000Z', status: 'COMPLETED', fareXof: 1500 }, driver: { id: 'd1', firstName: 'Koffi' }, vehicle: null, reviewGiven: null, reviewReceived: null, ...over,
});
const withClient = (b: ReservationItem, el: React.ReactElement, me?: { id: string }) => {
  const qc = new QueryClient();
  qc.setQueryData(['reservation', b.id], b);
  if (me) qc.setQueryData(['me'], me);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
};

describe('Critères d’évaluation (FEATURES.md § 4.1)', () => {
  it('le passager évalue six critères, dont la conduite', () => {
    expect(criteriaFor(false).map((c) => c.key)).toEqual(['punctuality', 'respect', 'commitment', 'communication', 'tripQuality', 'driving']);
  });

  it('le conducteur n’évalue pas la conduite', () => {
    expect(criteriaFor(true).map((c) => c.key)).not.toContain('driving');
    expect(criteriaFor(true)).toHaveLength(5);
  });
});

describe('Préparation de l’avis', () => {
  it('exige une note globale', () => {
    expect(reviewInput(0, {}, '')).toEqual({ ok: false, error: 'Choisis une note globale.' });
  });

  it('omet les critères non renseignés et le commentaire vide', () => {
    const r = reviewInput(4, { punctuality: 5, respect: 0, driving: undefined }, '   ');
    expect(r).toEqual({ ok: true, input: { rating: 4, punctuality: 5, comment: undefined } });
  });

  it('nettoie le commentaire et refuse les notes hors 1–5', () => {
    const r = reviewInput(5, { punctuality: 9, respect: 3 }, ' Très ponctuel ');
    expect(r).toEqual({ ok: true, input: { rating: 5, respect: 3, comment: 'Très ponctuel' } });
  });
});

describe('Écran d’évaluation', () => {
  it('propose la note globale, les critères facultatifs, le commentaire et l’envoi (textes du mobile)', () => {
    const html = withClient(booking(), <ReviewForm bookingId="b1" />, { id: 'u1' });
    for (const s of ['Comment s’est passé le trajet ?', 'Cotonou → Porto-Novo', 'Note globale', 'Détails (facultatif)', 'Ponctualité', 'Conduite', 'Commentaire (facultatif)', 'Ne mets ni numéro de téléphone ni adresse.', 'Envoyer mon avis']) expect(html).toContain(s);
    expect(html).toContain('maxLength="500"');
    expect(html.match(/role="radiogroup"/g)).toHaveLength(7); // note globale + six critères
  });

  it('sans la conduite quand l’utilisateur est le conducteur', () => {
    const html = withClient(booking(), <ReviewForm bookingId="b1" />, { id: 'd1' });
    expect(html).not.toContain('Conduite');
    expect(html.match(/role="radiogroup"/g)).toHaveLength(6);
  });

  it('transmet l’identifiant de la réservation', async () => {
    const ui = (await ReviewPage({ params: Promise.resolve({ bookingId: 'b5' }) })) as React.ReactElement<{ bookingId: string }>;
    expect(ui.props.bookingId).toBe('b5');
  });
});

describe('Bouton « Évaluer ce trajet » du détail', () => {
  const detail = (b: ReservationItem) => withClient(b, <BookingDetail id={b.id} />);

  it('proposé pour un trajet terminé pas encore évalué', () => {
    expect(detail(booking())).toContain('href="/app/avis/b1"');
  });

  it('absent si déjà évalué, ou si le trajet n’est pas terminé', () => {
    expect(detail(booking({ reviewGiven: { id: 'r1', rating: 5 } }))).not.toContain('/app/avis/');
    expect(detail(booking({ completedAt: null }))).not.toContain('/app/avis/');
  });
});
