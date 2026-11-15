import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { pageExists } from './helpers/page-exists';
import type { DriverProfile, RecurringTrip, Trip } from '@/lib/api-types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page from '@/app/app/(connecte)/conduire/page';
import { DriveHub } from '@/components/driver/DriveHub';
import { DRIVER_KEY } from '@/lib/queries';

const driver = (over: Partial<DriverProfile> = {}): DriverProfile =>
  ({ userId: 'u', verificationStatus: 'VERIFIED', rejectionReason: null, suspended: false, documents: [], vehicles: [], eligibility: { eligible: true, reasons: [] }, ...over }) as DriverProfile;
const trip = (over: Partial<Trip> = {}): Trip => ({ id: 't1', originLabel: 'Porto-Novo', destinationLabel: 'Cotonou', departureAt: '2030-01-01T07:00:00.000Z', status: 'SCHEDULED', seatsTotal: 3, seatsAvailable: 2, ...over }) as Trip;
const rule = { id: 'r1', originLabel: 'Calavi', destinationLabel: 'Cotonou', weekdays: [1, 2, 3, 4, 5], departureTime: '07:30', seats: 3, active: true } as RecurringTrip;

const render = (d: DriverProfile | null, trips: Trip[] = [], rules: RecurringTrip[] = []) => {
  const qc = new QueryClient();
  qc.setQueryData(DRIVER_KEY, d);
  qc.setQueryData(['my-trips'], trips);
  qc.setQueryData(['recurring'], rules);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><DriveHub /></QueryClientProvider>);
};

describe('Onglet Conduire', () => {
  it('sans candidature : invite à devenir conducteur', () => {
    const html = render(null);
    expect(html).toContain('Partage tes trajets');
    expect(html).toContain('href="/app/conduire/candidature"');
    expect(html).not.toContain('Proposer un trajet');
  });

  it('conducteur éligible : dossier, raccourcis, prochains trajets triés, trajets réguliers', () => {
    const html = render(driver(), [trip({ id: 'b', departureAt: '2030-01-02T07:00:00.000Z' }), trip({ id: 'a' }), trip({ id: 'x', status: 'COMPLETED' })], [rule, { ...rule, id: 'r2', active: false }]);
    for (const s of ['Mon dossier', 'Véhicule vérifié'.length ? 'Vérifié' : '', 'href="/app/conduire/trajets/nouveau"', 'href="/app/conduire/trajets"', 'href="/app/conduire/vehicules"', 'href="/app/reversements"', 'Mes prochains trajets', '1/3 place(s) réservée(s)', 'Trajets réguliers', 'Calavi → Cotonou', 'Arrêter ce trajet régulier']) expect(html).toContain(s);
    expect(html.indexOf('/app/conduire/trajet/a')).toBeLessThan(html.indexOf('/app/conduire/trajet/b'));
    expect(html).not.toContain('/app/conduire/trajet/x');
    expect(html.match(/Arrêter ce trajet régulier"/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });

  it('dossier non éligible : publication désactivée avec les raisons', () => {
    const html = render(driver({ eligibility: { eligible: false, reasons: ['Permis manquant'] } }));
    expect(html).toContain('Permis manquant');
    expect(html).toContain('La publication est disponible dès que ton dossier est vérifié et complet.');
    expect(html).not.toContain('href="/app/conduire/trajets/nouveau"');
  });

  it('dossier suspendu ou refusé : le dit', () => {
    expect(render(driver({ suspended: true }))).toContain('Suspendu');
    expect(render(driver({ rejectionReason: 'Photo floue' }))).toContain('Photo floue');
  });

  it('aucun trajet : état vide', () => expect(render(driver())).toContain('Aucun trajet à venir.'));

  it('chaque lien mène à une page qui existe', () => {
    for (const href of [...render(driver(), [trip()], [rule]).matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1])) {
      expect(pageExists(href), href).toBe(true);
    }
  });

  it('la page se rend', () => expect(Page()).toBeTruthy());
});
