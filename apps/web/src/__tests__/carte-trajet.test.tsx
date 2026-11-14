import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { SearchResult } from '@/lib/api-types';
import { demoMode } from '@/lib/demo';
import { liveSeats, plural, totalFor } from '@/lib/trip-card';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { KeyValue, PhotoGallery, Toggle, VehicleThumb } from '@/components/ui/extras';
import { TripCard } from '@/components/trips/TripCard';

const result = (over: Partial<SearchResult> = {}): SearchResult => ({
  tripId: 't1', score: 86, factors: [{ code: 'time', value: 0.9, label: 'Heure proche de la tienne' }], detourMin: 4, departureAt: '2026-11-20T06:30:00.000Z',
  originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', origin: { lat: 6.37, lng: 2.39 }, destination: { lat: 6.49, lng: 2.62 }, seatsAvailable: 3, fareXof: 1500,
  driver: { id: 'd1', firstName: 'Koffi', verified: true, identityVerified: true, rating: 4.5, ratingCount: 10 },
  vehicle: { brand: 'Toyota', model: 'Yaris', color: 'Blanc', verified: true, photos: [] }, ...over,
});
const render = (el: React.ReactElement) => renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}>{el}</QueryClientProvider>);

describe('Prix affiché (tests du mobile repris)', () => {
  it('prend le total fourni, sinon prix × places, jamais « gratuit » inventé', () => {
    expect(totalFor({ fareXof: 500, totalFareXof: 1000, seatsRequested: 2 })).toBe(1000);
    expect(totalFor({ fareXof: 500, seatsRequested: 3 })).toBe(1500);
    expect(totalFor({ fareXof: null })).toBeNull();
    expect(totalFor({ fareXof: 0, totalFareXof: 0 })).toBe(0);
  });

  it('places en direct, sinon valeur de la recherche', () => {
    expect(liveSeats({ seatsAvailable: 1, bookable: true }, 3)).toEqual({ seats: 1, bookable: true });
    expect(liveSeats(undefined, 3)).toEqual({ seats: 3, bookable: true });
    expect(liveSeats(undefined, 0)).toEqual({ seats: 0, bookable: false });
    expect(plural(1, 'place', 'places')).toBe('place');
    expect(plural(2, 'place', 'places')).toBe('places');
  });
});

describe('Carte de trajet', () => {
  it('affiche heure, prix, trajet, conducteur, véhicule, confiance et compatibilité', () => {
    const html = render(<TripCard r={result()} href="/app/trajet/t1?places=1" />);
    for (const s of ['07:30', 'par personne', 'Cotonou → Porto-Novo', 'Koffi', 'Toyota Yaris · Blanc', 'Conducteur vérifié', 'Identité vérifiée', 'Véhicule vérifié', '3 places restantes', '86 %', 'détour 4 min']) expect(html).toContain(s);
    expect(html).toContain('href="/app/trajet/t1?places=1"');
  });

  it('annonce le trajet entier dans l’étiquette du lien (lecteurs d’écran)', () => {
    expect(render(<TripCard r={result()} href="/x" />)).toMatch(/aria-label="Trajet à 07:30 avec Koffi, .*FCFA, 3 places restantes"/);
  });

  it('total pour plusieurs places, complet, prix absent', () => {
    expect(render(<TripCard r={result({ seatsRequested: 2, totalFareXof: 3000 })} href="/x" />)).toContain('total pour 2 places');
    const full = render(<TripCard r={result({ seatsAvailable: 0 })} href="/x" />);
    expect(full).toContain('Complet');
    expect(render(<TripCard r={result({ fareXof: null })} href="/x" />)).toContain('prix non indiqué');
  });

  it('« Pourquoi ce trajet ? » déplie les facteurs et rappelle que ce n’est pas une garantie', () => {
    const closed = render(<TripCard r={result()} href="/x" onWhy={() => undefined} />);
    expect(closed).toContain('Pourquoi ce trajet ?');
    expect(closed).toContain('aria-expanded="false"');
    const open = render(<TripCard r={result()} href="/x" onWhy={() => undefined} showWhy />);
    expect(open).toContain('Heure proche de la tienne');
    expect(open).toContain('Ce n’est pas une garantie');
  });

  it('sans conducteur nommé ni véhicule', () => {
    const html = render(<TripCard r={result({ driver: { id: 'd', firstName: null, verified: false, rating: null, ratingCount: 0 }, vehicle: null })} href="/x" />);
    expect(html).toContain('Conducteur');
    expect(html).not.toContain('Conducteur vérifié');
    expect(html).toContain('Aucune photo du véhicule');
  });
});

describe('Éléments communs', () => {
  it('interrupteur : état annoncé et écrit', () => {
    const on = renderToStaticMarkup(<Toggle label="Identité vérifiée seulement" value onChange={() => undefined} />);
    expect(on).toContain('role="switch"');
    expect(on).toContain('aria-checked="true"');
    expect(on).toContain('Oui');
    expect(renderToStaticMarkup(<Toggle label="x" value={false} onChange={() => undefined} />)).toContain('Non');
  });

  it('vignette : initiales sans photo, image décrite avec photo', () => {
    expect(renderToStaticMarkup(<VehicleThumb brand="Toyota" />)).toContain('TO');
    const img = renderToStaticMarkup(<VehicleThumb brand="Toyota" uri="https://stockage.exemple/p.jpg" />);
    expect(img).toContain('alt="Photo du véhicule Toyota"');
  });

  it('galerie : vide = rien, sinon photos numérotées', () => {
    expect(renderToStaticMarkup(<PhotoGallery photos={[]} label="Photos" />)).toBe('');
    expect(renderToStaticMarkup(<PhotoGallery photos={['a', 'b']} label="Photos" />)).toContain('Photos, photo 2 sur 2');
  });

  it('ligne libellé / valeur', () => {
    const html = renderToStaticMarkup(<KeyValue label="Commission" value="150 FCFA" strong />);
    expect(html).toContain('Commission');
    expect(html).toContain('ui-kv__value--strong');
  });

  it('bannière de démonstration : explicite sinon développement seulement', () => {
    expect(demoMode({ NEXT_PUBLIC_DEMO_MODE: '1', NODE_ENV: 'production' })).toBe(true);
    expect(demoMode({ NEXT_PUBLIC_DEMO_MODE: '0', NODE_ENV: 'development' })).toBe(false);
    expect(demoMode({ NODE_ENV: 'development' })).toBe(true);
    expect(demoMode({ NODE_ENV: 'production' })).toBe(false);
  });
});
