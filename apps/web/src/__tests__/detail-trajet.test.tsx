import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Quote, SearchResult, Trip } from '@/lib/api-types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import TripPage from '@/app/app/(connecte)/trajet/[id]/page';
import { CompatibilityBlock, DriverBlock, PoliciesBlock, QuoteBlock, VehicleBlock } from '@/components/trips/TripDetailBlocks';
import { placesFrom, TripDetail } from '@/components/trips/TripDetail';
import { searchHintKey } from '@/lib/search';

const quote = (over: Partial<Quote> = {}): Quote => ({
  priceXof: 1500, seats: 2, subtotalXof: 3000, commissionXof: 300, passengerPaysXof: 3000, driverNetXof: 2700,
  commission: { mode: 'PERCENT', value: 10, chargedTo: 'DRIVER' }, paymentRequired: true,
  cancellationPolicy: { tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }] }, ...over,
});
const trip = (over: Partial<Trip> = {}): Trip => ({
  id: 't1', driverId: 'd1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2026-11-20T06:30:00.000Z', seatsTotal: 3, seatsAvailable: 2, maxDetourMin: 5, fareXof: 1500, suggestedFareXof: 1500,
  notes: null, status: 'SCHEDULED', vehicle: { brand: 'Toyota', model: 'Yaris', color: 'Blanc', verified: true, photos: [] }, driver: { id: 'd1', firstName: 'Koffi', verified: true, identityVerified: true, rating: 4.5, ratingCount: 10 }, ...over,
});
const render = (el: React.ReactElement, seed?: (qc: QueryClient) => void) => {
  const qc = new QueryClient();
  seed?.(qc);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
};

describe('Bloc prix', () => {
  it('détaille places, total et commission à la charge du conducteur (n’augmente pas le total)', () => {
    const html = renderToStaticMarkup(<QuoteBlock quote={quote()} loading={false} />);
    expect(html).toContain('× 2 places');
    expect(html).toContain('Total à payer');
    expect(html).toContain('n’augmente pas ton total');
    expect(html).not.toContain('Commission de la plateforme</span>');
  });

  it('affiche la commission quand le passager la paie', () => {
    expect(renderToStaticMarkup(<QuoteBlock quote={quote({ commission: { mode: 'PERCENT', value: 10, chargedTo: 'PASSENGER' } })} loading={false} />)).toContain('Commission de la plateforme');
  });

  it('distingue gratuit et paiement non activé, chargement et indisponible', () => {
    expect(renderToStaticMarkup(<QuoteBlock quote={quote({ paymentRequired: false, priceXof: 0, commissionXof: 0 })} loading={false} />)).toContain('Trajet gratuit : aucun paiement.');
    expect(renderToStaticMarkup(<QuoteBlock quote={quote({ paymentRequired: false })} loading={false} />)).toContain('se fait avec le conducteur');
    expect(renderToStaticMarkup(<QuoteBlock quote={undefined} loading />)).toContain('Calcul du prix…');
    expect(renderToStaticMarkup(<QuoteBlock quote={undefined} loading={false} />)).toContain('pas disponible pour le moment');
  });
});

describe('Blocs véhicule, conducteur, compatibilité, politiques', () => {
  it('véhicule : plaque seulement si l’API la donne, sinon message', () => {
    expect(renderToStaticMarkup(<VehicleBlock vehicle={{ brand: 'Toyota', model: 'Yaris', color: 'Blanc', plate: 'AB 1234' }} />)).toContain('Plaque : AB 1234');
    const html = renderToStaticMarkup(<VehicleBlock vehicle={trip().vehicle} />);
    expect(html).toContain('La plaque s’affiche après acceptation de ta demande.');
    expect(html).toContain('pas encore ajouté de photo');
    expect(renderToStaticMarkup(<VehicleBlock vehicle={undefined} />)).toBe('');
  });

  it('conducteur : badges, trajets, trois avis au plus, lien « Voir les avis » seulement s’il est fourni', () => {
    const summary = { rating: 4.5, ratingCount: 10, completedTrips: 7, comments: [{ comment: 'Ponctuel' }, { comment: null }, { comment: 'Aimable' }, { comment: 'Prudent' }, { comment: 'Quatrième' }] };
    const html = renderToStaticMarkup(<DriverBlock trip={trip()} summary={summary} />);
    for (const s of ['Koffi', 'Dossier vérifié', 'Identité vérifiée', '7 trajet(s) effectué(s)', '« Ponctuel »', '« Aimable »', '« Prudent »']) expect(html).toContain(s);
    expect(html).not.toContain('Quatrième');
    expect(html).not.toContain('Voir les avis');
    expect(renderToStaticMarkup(<DriverBlock trip={trip()} summary={summary} reviewsHref="/app/evaluations/d1" />)).toContain('href="/app/evaluations/d1"');
  });

  it('compatibilité : absente sans recherche, teinte selon le score, rappel que ce n’est pas une garantie', () => {
    expect(renderToStaticMarkup(<CompatibilityBlock hint={undefined} />)).toBe('');
    const hint = { score: 90, factors: [{ code: 'time', value: 1, label: 'Heure proche' }] } as unknown as SearchResult;
    const html = renderToStaticMarkup(<CompatibilityBlock hint={hint} />);
    expect(html).toContain('90 % de compatibilité');
    expect(html).toContain('ui-badge--good');
    expect(html).toContain('ne mesure ni la sécurité ni la fiabilité');
    expect(renderToStaticMarkup(<CompatibilityBlock hint={{ ...hint, score: 75 } as SearchResult} />)).toContain('ui-badge--warn');
  });

  it('politiques : annulation par paliers seulement si paiement dans l’application, préférences et étapes', () => {
    const html = renderToStaticMarkup(<PoliciesBlock quote={quote()} trip={trip({ waypoints: [{ seq: 1, label: 'Godomey', isMeetingPoint: false }, { seq: 2, label: 'Station', isMeetingPoint: true }] })} />);
    expect(html).toContain('Politique d’annulation');
    expect(html).toContain('Étapes : Godomey');
    expect(html).not.toContain('Station'); // un point de rendez-vous n'est pas une étape
    expect(renderToStaticMarkup(<PoliciesBlock quote={quote({ paymentRequired: false })} trip={trip()} />)).not.toContain('Politique d’annulation');
  });
});

describe('Page du détail', () => {
  it('borne le nombre de places de l’adresse à 1–4', () => {
    expect([placesFrom('2'), placesFrom('9'), placesFrom('0'), placesFrom('x'), placesFrom(undefined), placesFrom('-3')]).toEqual([2, 4, 1, 1, 1, 1]);
  });

  it('transmet l’identifiant et la première valeur de ?places=', async () => {
    const ui = (await TripPage({ params: Promise.resolve({ id: 'abc' }), searchParams: Promise.resolve({ places: ['2', '4'] }) })) as React.ReactElement<{ id: string; places: string }>;
    expect(ui.props).toMatchObject({ id: 'abc', places: '2' });
  });

  it('affiche le trajet, le prix du devis et la compatibilité de la recherche d’origine', () => {
    const html = render(<TripDetail id="t1" places="2" />, (qc) => {
      qc.setQueryData(['trip', 't1'], trip());
      qc.setQueryData(['quote', 't1', 2], quote());
      qc.setQueryData(searchHintKey('t1'), { score: 88, factors: [{ code: 'time', value: 1, label: 'Heure proche' }] });
      qc.setQueryData(['seats', 't1'], { seatsAvailable: 2, bookable: true });
    });
    for (const s of ['Cotonou → Porto-Novo', '2 places restantes', 'Total à payer', '88 % de compatibilité', 'Koffi', 'Toyota Yaris']) expect(html).toContain(s);
    expect(html).toContain('>Réserver</h2>');
    expect(html).toContain('href="/app/evaluations/d1"'); // « Voir les avis » du conducteur
  });

  it('signale un trajet complet ou non publié', () => {
    const html = render(<TripDetail id="t1" />, (qc) => qc.setQueryData(['trip', 't1'], trip({ status: 'DRAFT', seatsAvailable: 0 })));
    expect(html).toContain('Complet');
    expect(html).toContain('Brouillon');
    expect(html).toContain('n’est plus disponible à la réservation');
  });
});
