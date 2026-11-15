import { readFileSync } from 'node:fs';
import path from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Trip, TripBooking } from '@/lib/api-types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import Page from '@/app/app/(connecte)/conduire/trajet/[id]/annuler/page';
import { DriverCancel } from '@/components/driver/DriverCancel';
import { affectedPassengers } from '@/lib/driver-cancel';

const trip = { id: 't1', originLabel: 'Porto-Novo', destinationLabel: 'Cotonou', departureAt: '2030-01-01T07:00:00.000Z', status: 'SCHEDULED' } as Trip;
const b = (status: TripBooking['status'], seats: number) => ({ status, seats }) as Pick<TripBooking, 'status' | 'seats'>;
const render = (list?: Pick<TripBooking, 'status' | 'seats'>[]) => {
  const qc = new QueryClient();
  qc.setQueryData(['trip', 't1'], trip);
  if (list) qc.setQueryData(['trip-bookings', 't1'], list);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><DriverCancel id="t1" /></QueryClientProvider>);
};

describe('Annulation d’un trajet par le conducteur', () => {
  it('avertit, décrit les conséquences et propose de garder le trajet', () => {
    const html = render([b('ACCEPTED', 2), b('PENDING', 1), b('REJECTED', 3)]);
    for (const s of ['Annuler ce trajet ?', 'Porto-Novo → Cotonou', 'pénalise fortement ta fiabilité', '2 réservation(s) (3 place(s)) seront annulées.', 'remboursés intégralement', 'Confirmer l’annulation du trajet', 'href="/app/conduire/trajet/t1"', 'Garder le trajet']) expect(html).toContain(s);
  });

  it('sans réservation : le dit', () => expect(render([])).toContain('Aucune réservation en cours.'));

  it('compte seulement les demandes en attente et acceptées', () => {
    expect(affectedPassengers([b('ACCEPTED', 2), b('PENDING', 1), b('CANCELLED', 4)])).toEqual({ bookings: 2, seats: 3 });
    expect(affectedPassengers([])).toEqual({ bookings: 0, seats: 0 });
  });

  it('même calcul que le mobile', () => {
    const src = readFileSync(path.resolve(__dirname, '../../../mobile/app/driver/cancel/[id].tsx'), 'utf8');
    expect(src).toContain("b.status === 'PENDING' || b.status === 'ACCEPTED'");
    expect(src).toContain('active.reduce((n, b) => n + b.seats, 0)');
  });

  it('la page se rend', async () => expect(await Page({ params: Promise.resolve({ id: 't1' }) })).toBeTruthy());
});
