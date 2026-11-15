import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { ReservationItem, Trip } from '@/lib/api-types';
import { formatXof } from '@/lib/format';
import { adjustmentMessage, shareText } from '@/lib/reservation';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import BookingPage from '@/app/app/(connecte)/reservation/[id]/page';
import { BookingDetail } from '@/components/bookings/BookingDetail';

const booking = (over: Partial<ReservationItem> = {}): ReservationItem => ({
  id: 'b1', tripId: 't1', seats: 2, status: 'ACCEPTED', pickupLabel: 'Carrefour Étoile', dropoffLabel: null, expiresAt: null, completedAt: null, createdAt: '2026-11-14T10:00:00Z', phase: 'UPCOMING',
  trip: { id: 't1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2026-11-20T06:30:00.000Z', status: 'SCHEDULED', fareXof: 1500 },
  driver: { id: 'd1', firstName: 'Koffi' }, vehicle: { brand: 'Toyota', model: 'Yaris', color: 'Blanc' }, reviewGiven: null, reviewReceived: null, ...over,
});
const render = (b: ReservationItem, plate?: string) => {
  const qc = new QueryClient();
  qc.setQueryData(['reservation', b.id], b);
  if (plate) qc.setQueryData(['trip', b.tripId], { id: b.tripId, vehicle: { brand: 'Toyota', model: 'Yaris', color: 'Blanc', plate } } as Trip);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <BookingDetail id={b.id} />
    </QueryClientProvider>,
  );
};

describe('Ajustement après un changement de places', () => {
  it('sans changement de prix, complément dû, remboursement, et ajustement traité par l’équipe', () => {
    expect(adjustmentMessage(null)).toBe('Nombre de places modifié.');
    expect(adjustmentMessage({ deltaXof: 0, handled: true })).toBe('Nombre de places modifié.');
    expect(adjustmentMessage({ deltaXof: 1500, handled: true })).toBe(`Nombre de places modifié : un complément de ${formatXof(1500)} est dû.`);
    expect(adjustmentMessage({ deltaXof: -1500, handled: true })).toContain('te seront remboursés');
    expect(adjustmentMessage({ deltaXof: 500, handled: false })).toContain('sera traité par l’équipe');
  });
});

describe('Partage du trajet', () => {
  it('utilise la feuille de partage du téléphone', async () => {
    const share = vi.fn().mockResolvedValue(undefined);
    expect(await shareText('Suis mon trajet', { share })).toBe('shared');
    expect(share).toHaveBeenCalledWith({ text: 'Suis mon trajet' });
  });

  it('fermer la feuille de partage n’est pas une erreur', async () => {
    const abort = Object.assign(new Error('x'), { name: 'AbortError' });
    expect(await shareText('t', { share: vi.fn().mockRejectedValue(abort) })).toBe('cancelled');
  });

  it('copie le lien quand le partage n’existe pas ou échoue', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    expect(await shareText('lien', { clipboard: { writeText } })).toBe('copied');
    expect(await shareText('lien', { share: vi.fn().mockRejectedValue(new Error('refusé')), clipboard: { writeText } })).toBe('copied');
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it('lève une erreur lisible quand rien ne marche', async () => {
    await expect(shareText('lien', {})).rejects.toThrow('Partage impossible sur cet appareil');
    await expect(shareText('lien', undefined)).rejects.toThrow();
  });
});

describe('Détail d’une réservation', () => {
  it('réservation acceptée : statuts, détails, plaque, changement de places et partage', () => {
    const html = render(booking(), 'AB 1234');
    for (const s of ['Cotonou → Porto-Novo', 'Acceptée', 'Prise en charge : Carrefour Étoile', 'Conducteur : Koffi', 'plaque AB 1234', 'Vérifie le véhicule et la plaque avant de monter.', 'Modifier le nombre de places', 'Partager mon trajet avec un proche', '2 places · ']) expect(html).toContain(s);
  });

  it('en attente du conducteur : délai de réponse annoncé, remboursement si pas de réponse', () => {
    const html = render(booking({ status: 'PENDING', expiresAt: '2026-11-21T06:30:00.000Z' }));
    expect(html).toContain('En attente de la réponse du conducteur');
    expect(html).toContain('Sans réponse, la demande expire et tu es remboursé(e).');
    expect(html).not.toContain('Partager mon trajet'); // seulement une fois acceptée
  });

  it('en attente de paiement : prévient que le conducteur ne l’est qu’après le paiement', () => {
    const html = render(booking({ status: 'AWAITING_PAYMENT', expiresAt: new Date(Date.now() + 10 * 60_000).toISOString() }));
    expect(html).toContain('En attente de ton paiement');
    expect(html).toContain('Le conducteur n’est prévenu qu’après le paiement.');
    expect(html).not.toContain('Modifier le nombre de places');
  });

  it('délai de paiement dépassé', () => {
    expect(render(booking({ status: 'AWAITING_PAYMENT', expiresAt: '2026-01-01T00:00:00.000Z' }))).toContain('Le délai de paiement est dépassé');
  });

  it('trajet annulé par le conducteur', () => {
    const html = render(booking({ status: 'CANCELLED', trip: { ...booking().trip, status: 'CANCELLED' } }));
    expect(html).toContain('Le conducteur a annulé ce trajet.');
    expect(html).toContain('href="/app/remplacement/b1"');
    expect(html).not.toContain('Modifier le nombre de places');
  });

  it('prix gratuit, non indiqué, et évaluation donnée', () => {
    expect(render(booking({ trip: { ...booking().trip, fareXof: 0 } }))).toContain('gratuit');
    expect(render(booking({ trip: { ...booking().trip, fareXof: null } }))).toContain('prix non indiqué');
    expect(render(booking({ reviewGiven: { id: 'r1', rating: 4 } }))).toContain('Tu as évalué ce trajet (4/5).');
  });

  it('transmet l’identifiant de la page', async () => {
    const ui = (await BookingPage({ params: Promise.resolve({ id: 'b9' }) })) as React.ReactElement<{ id: string }>;
    expect(ui.props.id).toBe('b9');
  });
});

describe('Signaler un incident', () => {
  it('proposé pour une réservation acceptée ou terminée, avec la réservation et le trajet', () => {
    expect(render(booking())).toContain('href="/app/incidents/nouveau?bookingId=b1&amp;tripId=t1"');
    expect(render(booking({ completedAt: '2026-11-20T08:00:00Z' }))).toContain('Signaler un incident');
  });

  it('absent pour une demande encore en attente', () => {
    expect(render(booking({ status: 'PENDING' }))).not.toContain('Signaler un incident');
  });
});

describe('Sécurité depuis la réservation', () => {
  it('signaler le conducteur et accéder à l’urgence', () => {
    const html = render(booking());
    expect(html).toContain('href="/app/signaler?bookingId=b1&amp;tripId=t1&amp;targetId=d1"');
    expect(html).toContain('href="/app/urgence?tripId=t1"');
  });

  it('pas d’urgence pour une demande en attente', () => {
    expect(render(booking({ status: 'PENDING' }))).not.toContain('/app/urgence');
  });
});

describe('Messages avec le conducteur', () => {
  it('disponibles pour une demande en attente ou acceptée, pas ensuite', () => {
    expect(render(booking())).toContain('href="/app/messages/b1"');
    expect(render(booking({ status: 'PENDING' }))).toContain('Messages avec le conducteur');
    expect(render(booking({ status: 'CANCELLED' }))).not.toContain('/app/messages/b1');
  });
});
