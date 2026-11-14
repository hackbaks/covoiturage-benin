import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Trip, TripBooking } from '@/lib/api-types';
import { POSITION_INTERVAL_MS, shouldSend, startTracking, type TrackingState } from '@/lib/tracking';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import DriverTripPage from '@/app/app/(connecte)/conduire/trajet/[id]/page';
import { DriverTripDetail } from '@/components/driver/DriverTripDetail';

describe('Fréquence d’envoi de la position (test du mobile repris)', () => {
  it('limite la fréquence d’envoi', () => {
    expect(shouldSend(null, 1000)).toBe(true);
    expect(shouldSend(1000, 5000)).toBe(false);
    expect(shouldSend(1000, 16_000)).toBe(true);
    expect(POSITION_INTERVAL_MS).toBe(15_000);
  });
});

describe('Suivi de position', () => {
  const fakeGeo = () => {
    let ok: PositionCallback = () => undefined;
    let ko: PositionErrorCallback = () => undefined;
    const geo = { watchPosition: vi.fn((s: PositionCallback, e: PositionErrorCallback) => { ok = s; ko = e; return 7; }), clearWatch: vi.fn() };
    const pos = (lat = 6.4, lng = 2.4) => ({ coords: { latitude: lat, longitude: lng } }) as GeolocationPosition;
    return { geo, emit: (p = pos()) => ok(p), fail: (code: number) => ko({ code } as GeolocationPositionError) };
  };

  it('envoie la position, au plus une fois toutes les 15 s', async () => {
    const { geo, emit } = fakeGeo();
    const send = vi.fn().mockResolvedValue(undefined);
    const states: TrackingState[] = [];
    let t = 0;
    startTracking(geo, send, (s) => states.push(s), () => t);
    emit();
    t = 5000;
    emit();
    t = 16_000;
    emit();
    await Promise.resolve();
    expect(send).toHaveBeenCalledTimes(2);
    expect(send).toHaveBeenCalledWith({ lat: 6.4, lng: 2.4 });
    expect(states[0]).toBe('on');
  });

  it('signale une localisation refusée, une autre erreur, un envoi en échec et l’absence de géolocalisation', async () => {
    const a = fakeGeo();
    const sa: TrackingState[] = [];
    startTracking(a.geo, vi.fn(), (s) => sa.push(s));
    a.fail(1);
    expect(sa.at(-1)).toBe('denied');
    a.fail(2);
    expect(sa.at(-1)).toBe('error');

    const b = fakeGeo();
    const sb: TrackingState[] = [];
    startTracking(b.geo, vi.fn().mockRejectedValue(new Error('réseau')), (s) => sb.push(s));
    b.emit();
    await new Promise((r) => setTimeout(r, 0));
    expect(sb.at(-1)).toBe('error');

    const sc: TrackingState[] = [];
    startTracking(undefined, vi.fn(), (s) => sc.push(s));
    expect(sc).toEqual(['error']);
  });

  it('l’arrêt coupe le suivi et ignore les réponses tardives', async () => {
    const { geo, emit } = fakeGeo();
    const states: TrackingState[] = [];
    let release: () => void = () => undefined;
    const send = vi.fn(() => new Promise<void>((r) => { release = r; }));
    const stop = startTracking(geo, send, (s) => states.push(s));
    emit();
    stop();
    expect(geo.clearWatch).toHaveBeenCalledWith(7);
    const before = states.length;
    release();
    await Promise.resolve();
    expect(states.length).toBe(before);
    emit();
    expect(send).toHaveBeenCalledTimes(1); // plus aucun envoi après l'arrêt
  });
});

const trip = (over: Partial<Trip> = {}): Trip => ({ id: 't1', driverId: 'd1', originLabel: 'Cotonou', destinationLabel: 'Porto-Novo', departureAt: '2026-11-20T06:30:00.000Z', seatsTotal: 3, seatsAvailable: 1, maxDetourMin: 5, fareXof: 1500, suggestedFareXof: 1500, notes: null, status: 'SCHEDULED', ...over });
const booking = (over: Partial<TripBooking> = {}): TripBooking => ({ id: 'b1', status: 'PENDING', seats: 1, pickupLabel: null, dropoffLabel: null, expiresAt: null, createdAt: '2026-11-14T10:00:00Z', passenger: { id: 'p1', firstName: 'Awa' }, ...over });
const render = (t: Trip, list: TripBooking[]) => {
  const qc = new QueryClient();
  qc.setQueryData(['trip', t.id], t);
  qc.setQueryData(['trip-bookings', t.id], list);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><DriverTripDetail id={t.id} /></QueryClientProvider>);
};

describe('Trajet côté conducteur', () => {
  it('trajet à venir : places réservées, prix, démarrer et partager', () => {
    const html = render(trip(), []);
    for (const s of ['Cotonou → Porto-Novo', '2/3 place(s) réservée(s)', 'Demandes et passagers', 'Aucune demande pour l’instant.', 'Démarrer le trajet', 'Partager mon trajet avec un proche', 'href="/app/conduire/trajet/t1/modifier"', 'href="/app/conduire/trajet/t1/annuler"']) expect(html).toContain(s);
    expect(html).not.toContain('Terminer le trajet');
  });

  it('demande en attente : accepter ou refuser ; acceptée : passager absent', () => {
    const pending = render(trip(), [booking()]);
    for (const s of ['Awa', 'Accepter', 'Refuser']) expect(pending).toContain(s);
    expect(pending).not.toContain('Passager absent');
    const accepted = render(trip(), [booking({ status: 'ACCEPTED', pickupLabel: 'Carrefour' })]);
    expect(accepted).toContain('Passager absent');
    expect(accepted).toContain('prise en charge : Carrefour');
    expect(accepted).not.toContain('Accepter');
  });

  it('trajet en cours : partage de position annoncé, terminer, plus de démarrage', () => {
    const html = render(trip({ status: 'IN_PROGRESS' }), []);
    expect(html).toContain('Démarrage du partage de position…');
    expect(html).toContain('Terminer le trajet');
    expect(html).not.toContain('Démarrer le trajet');
    expect(html).not.toContain('Passager absent');
  });

  it('messages avec un passager en attente ou accepté', () => {
    expect(render(trip(), [booking({ status: 'PENDING' })])).toContain('href="/app/messages/b1"');
    expect(render(trip(), [booking({ status: 'ACCEPTED' })])).toContain('href="/app/messages/b1"');
    expect(render(trip(), [booking({ status: 'REJECTED' })])).not.toContain('/app/messages/');
  });

  it('signaler un passager, et urgence pendant le trajet', () => {
    expect(render(trip(), [booking({ status: 'ACCEPTED' })])).toContain('href="/app/signaler?bookingId=b1&amp;tripId=t1&amp;targetId=p1"');
    expect(render(trip({ status: 'IN_PROGRESS' }), [])).toContain('href="/app/urgence?tripId=t1"');
    expect(render(trip(), [])).not.toContain('/app/urgence');
  });

  it('trajet terminé ou annulé : aucune action', () => {
    for (const status of ['COMPLETED', 'CANCELLED'] as const) {
      const html = render(trip({ status }), [booking({ status: 'ACCEPTED' })]);
      for (const s of ['Démarrer le trajet', 'Terminer le trajet', 'Partager mon trajet', 'Passager absent']) expect(html).not.toContain(s);
    }
  });

  it('prix gratuit, et la page transmet l’identifiant', async () => {
    expect(render(trip({ fareXof: 0 }), [])).toContain('gratuit');
    const ui = (await DriverTripPage({ params: Promise.resolve({ id: 't9' }) })) as React.ReactElement<{ id: string }>;
    expect(ui.props.id).toBe('t9');
  });
});
