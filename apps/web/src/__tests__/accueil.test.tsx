import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AppNotification, DriverProfile, Me, ReservationItem } from '@/lib/api-types';
import { nextTrip } from '@/lib/home';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { HomeView } from '@/components/home/HomeView';

const me: Me = { id: 'u1', phone: '+2290197000000', firstName: 'Awa', lastName: 'Dossou', district: null, photoKey: null, consentAt: '2026-11-01T00:00:00Z', createdAt: '2026-11-01T00:00:00Z' };
const res = (over: Partial<ReservationItem> = {}): ReservationItem =>
  ({ id: 'b1', tripId: 't1', seats: 1, status: 'ACCEPTED', pickupLabel: null, dropoffLabel: null, expiresAt: null, completedAt: null, createdAt: '2030-01-01T00:00:00Z', phase: 'UPCOMING',
    trip: { id: 't1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2030-01-05T06:30:00.000Z', status: 'SCHEDULED', fareXof: 1500 }, driver: { id: 'd1', firstName: 'Koffi' }, vehicle: null, reviewGiven: null, reviewReceived: null, ...over }) as ReservationItem;
const drv = (eligible: boolean, reasons: string[] = []) => ({ userId: 'u1', verificationStatus: 'SUBMITTED', rejectionReason: null, suspended: false, documents: [], vehicles: [], eligibility: { eligible, reasons } }) as DriverProfile;
interface Seed { bookings?: ReservationItem[]; driver?: DriverProfile | null; notifications?: AppNotification[] }
const render = (user?: Me, seed: Seed = {}) => {
  const qc = new QueryClient();
  if (user) qc.setQueryData(['me'], user);
  qc.setQueryData(['reservations'], { items: seed.bookings ?? [], total: 0, take: 50, skip: 0 });
  qc.setQueryData(['driver'], seed.driver ?? null);
  qc.setQueryData(['notifications'], seed.notifications ?? []);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <HomeView />
    </QueryClientProvider>,
  );
};

describe('Accueil', () => {
  it('salue l’utilisateur et mène à la recherche (textes du mobile)', () => {
    const html = render(me);
    expect(html).toContain('Bonjour Awa Dossou');
    expect(html).toContain('Tu vas quelque part ? Ne fais pas forcément le trajet seul.');
    expect(html).toContain('Je cherche une place');
    expect(html).toContain('href="/app/recherche"');
  });

  it('reste lisible avant le chargement du profil', () => {
    expect(render()).toContain('Bonjour');
  });

  it('ne contient que des liens vers des pages qui existent', () => {
    const full = render(me, { bookings: [res(), res({ id: 'b2', status: 'AWAITING_PAYMENT', expiresAt: '2999-01-01T00:00:00Z' })], driver: drv(false, ['Permis manquant']) });
    const hrefs = [...full.matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(4);
    for (const href of hrefs) expect(pageExists(href), href).toBe(true);
  });

  it('« J’ai une place » mène à la candidature, puis à la publication une fois conducteur', () => {
    expect(render(me)).toContain('href="/app/conduire/candidature"');
    expect(render(me, { driver: drv(true) })).toContain('href="/app/conduire/trajets/nouveau"');
  });

  it('affiche le prochain trajet avec le conducteur', () => {
    const html = render(me, { bookings: [res()] });
    for (const s of ['Prochain trajet', 'Cotonou → Porto-Novo', 'avec Koffi', 'href="/app/reservation/b1"']) expect(html).toContain(s);
    expect(render(me)).not.toContain('Prochain trajet');
  });

  it('choisit le trajet le plus proche et ignore les trajets terminés ou annulés', () => {
    const later = res({ id: 'later', trip: { ...res().trip, departureAt: '2030-02-01T06:30:00.000Z' } });
    const done = res({ id: 'done', trip: { ...res().trip, status: 'COMPLETED' } });
    const waiting = res({ id: 'w', status: 'PENDING' });
    expect(nextTrip([later, res(), done, waiting])?.id).toBe('b1');
    expect(nextTrip([done, waiting])).toBeUndefined();
  });

  it('carte de paiement en attente seulement si le délai court encore', () => {
    const html = render(me, { bookings: [res({ id: 'p', status: 'AWAITING_PAYMENT', expiresAt: '2999-01-01T00:00:00Z' })] });
    expect(html).toContain('Paiement en attente');
    expect(html).toContain('href="/app/paiement/p"');
    expect(html).toContain('pour payer ta réservation');
    expect(render(me, { bookings: [res({ id: 'p', status: 'AWAITING_PAYMENT', expiresAt: '2000-01-01T00:00:00Z' })] })).not.toContain('Paiement en attente');
  });

  it('dossier conducteur incomplet : première raison et lien vers l’onglet Conduire', () => {
    const html = render(me, { driver: drv(false, ['Permis manquant', 'Autre']) });
    expect(html).toContain('Dossier conducteur');
    expect(html).toContain('Permis manquant');
    expect(html).not.toContain('Autre');
    expect(html).toContain('href="/app/conduire"');
    expect(render(me, { driver: drv(true) })).not.toContain('Dossier conducteur');
  });

  it('compte les notifications non lues et non archivées', () => {
    const n = (over: Partial<AppNotification>): AppNotification => ({ id: 'x', type: 'T', title: 't', body: '', payload: {}, readAt: null, archivedAt: null, createdAt: '2030-01-01T00:00:00Z', ...over });
    const html = render(me, { notifications: [n({ id: '1' }), n({ id: '2' }), n({ id: '3', readAt: 'x' }), n({ id: '4', archivedAt: 'x' })] });
    expect(html).toContain('Notifications, 2 non lues');
    expect(html).toContain('ui-iconbutton__badge');
    const none = render(me);
    expect(none).toContain('aria-label="Notifications"');
    expect(none).not.toContain('ui-iconbutton__badge');
  });
});
