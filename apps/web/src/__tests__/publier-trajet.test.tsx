import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DriverProfile } from '@/lib/api-types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page from '@/app/app/(connecte)/conduire/trajets/nouveau/page';
import { TripNew } from '@/components/trips/TripNew';
import { DRIVER_KEY } from '@/lib/queries';
import { toRecurring } from '@/lib/trip-publish';
import type { NewTripV2 } from '@/lib/endpoints-features';

const driver = (vehicles: DriverProfile['vehicles']): DriverProfile =>
  ({ userId: 'u', verificationStatus: 'VERIFIED', rejectionReason: null, suspended: false, documents: [], vehicles, eligibility: { eligible: true, reasons: [] } }) as DriverProfile;
const render = (data: DriverProfile | null) => {
  const qc = new QueryClient();
  qc.setQueryData(DRIVER_KEY, data);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><TripNew /></QueryClientProvider>);
};

describe('Proposer un trajet', () => {
  it('sans candidature : invite à devenir conducteur', () => {
    const html = render(null);
    expect(html).toContain('Dépose d’abord ta candidature');
    expect(html).toContain('href="/app/conduire/candidature"');
  });

  it('sans véhicule : invite à en ajouter', () => {
    const html = render(driver([]));
    expect(html).toContain('Ajoute d’abord un véhicule');
    expect(html).toContain('href="/app/conduire/vehicules/nouveau"');
  });

  it('avec un véhicule : affiche le formulaire de publication', () => {
    const html = render(driver([{ id: 'v1', plate: 'AB 1234', brand: 'Toyota', model: 'Yaris', color: 'Blanc', seats: 3 } as DriverProfile['vehicles'][number]]));
    expect(html).toContain('Départ');
    expect(html).toContain('Publier');
  });

  it('la page se rend', () => expect(Page()).toBeTruthy());
});

describe('Trajet régulier', () => {
  it('retire brouillon, préférences et étapes, et convertit l’heure en heure du Bénin', () => {
    const built = { originLabel: 'A', destinationLabel: 'B', departureAt: new Date('2030-01-07T06:30:00Z'), draft: false, preferences: { music: true }, waypoints: [{ label: 'x' }], seats: 2 } as unknown as NewTripV2;
    const r = toRecurring(built, [1, 3]) as unknown as Record<string, unknown>;
    expect(r.departureTime).toBe('07:30');
    expect(r.weekdays).toEqual([1, 3]);
    for (const k of ['departureAt', 'draft', 'preferences', 'waypoints']) expect(r).not.toHaveProperty(k);
    expect(r.seats).toBe(2);
  });
});
