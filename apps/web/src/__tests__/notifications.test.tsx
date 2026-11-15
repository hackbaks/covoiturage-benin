import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { AppNotification, NotificationPreferences } from '@/lib/api-types';
import { routeForNotification } from '@/lib/notification-route';
import { isUnread, quietHoursError, visibleNotifications } from '@/lib/notifications';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import ListPage from '@/app/app/(connecte)/notifications/page';
import PrefsPage from '@/app/app/(connecte)/notifications/preferences/page';
import { Notifications } from '@/components/notifications/Notifications';
import { NotificationPreferencesScreen } from '@/components/notifications/NotificationPreferences';

const n = (over: Partial<AppNotification> = {}): AppNotification => ({ id: 'n1', type: 'BOOKING_ACCEPTED', title: 'Réservation acceptée', body: 'Le conducteur a accepté.', payload: { bookingId: 'b1' }, readAt: null, archivedAt: null, createdAt: '2030-01-01T07:00:00.000Z', ...over });
const list = (items: AppNotification[]) => {
  const qc = new QueryClient();
  qc.setQueryData(['notifications'], items);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><Notifications /></QueryClientProvider>);
};
const prefs: NotificationPreferences = { disabledTypes: ['PAYMENT'], channels: { push: true, sms: false, email: true }, quietHours: { enabled: true, start: '22:00', end: '07:00' } };
const prefsHtml = (p: NotificationPreferences) => {
  const qc = new QueryClient();
  qc.setQueryData(['notification-preferences'], p);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><NotificationPreferencesScreen /></QueryClientProvider>);
};

describe('Centre de notifications', () => {
  it('affiche non lue / lue, le titre, le texte et mène à la réservation', () => {
    const html = list([n(), n({ id: 'n2', readAt: '2030-01-01T08:00:00.000Z', title: 'Trajet démarré', payload: { bookingId: 'b2' }, type: 'TRIP_STARTED' })]);
    for (const s of ['Non lue', 'Lue', 'Réservation acceptée', 'Le conducteur a accepté.', 'href="/app/reservation/b1"', 'href="/app/reservation/b2"', 'Marquer comme lue', 'Marquer comme non lue', 'Archiver', 'href="/app/notifications/preferences"']) expect(html).toContain(s);
  });

  it('masque les archivées ; état vide', () => {
    expect(list([n({ archivedAt: '2030-01-02T00:00:00.000Z' })])).toContain('Aucune notification');
    expect(visibleNotifications([n(), n({ id: 'n2', readAt: 'x' })], 'unread')).toHaveLength(1);
    expect(isUnread(n())).toBe(true);
  });

  it('une notification sans destination reste lisible, sans lien', () => {
    const html = list([n({ type: 'SOMETHING_ELSE', payload: {} })]);
    expect(html).toContain('Réservation acceptée');
    expect(html).not.toContain('href="/app/reservation');
  });

  it('chaque lien mène à une page qui existe', () => {
    for (const href of [...list([n(), n({ id: 'n3', type: 'REFUND_DONE', payload: {} })]).matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1])) expect(pageExists(href), href).toBe(true);
  });
});

describe('Destination d’une notification', () => {
  it('suit les cas du mobile, vers des pages web qui existent', () => {
    const cases: [Record<string, unknown>, string | null][] = [
      [{ type: 'NEW_MESSAGE', bookingId: 'b' }, '/app/messages/b'],
      [{ type: 'REVIEW_REQUEST', bookingId: 'b' }, '/app/avis/b'],
      [{ type: 'TRIP_CANCELLED', bookingId: 'b' }, '/app/remplacement/b'],
      [{ type: 'REPLACEMENT_OFFERED', bookingId: 'b' }, '/app/remplacement/b'],
      [{ type: 'TRIP_CANCELLED', tripId: 't' }, '/app/conduire/trajet/t'],
      [{ type: 'BOOKING_REQUESTED', tripId: 't' }, '/app/conduire/trajet/t'],
      [{ type: 'PAYMENT_FAILED', bookingId: 'b' }, '/app/paiement/b'],
      [{ type: 'PAYMENT_EXPIRED', bookingId: 'b' }, '/app/paiement/b'],
      [{ type: 'TRIP_STARTED', bookingId: 'b' }, '/app/reservation/b'],
      [{ type: 'REFUND_DONE' }, '/app/transactions'],
      [{ type: 'PAYOUT_RECEIVED' }, '/app/reversements'],
      [{ type: 'PAYMENT_DISPUTED' }, '/app/reversements'],
      [{ type: 'IDENTITY_VERIFIED' }, '/app/identite'],
      [{ type: 'VEHICLE_REJECTED' }, '/app/conduire/vehicules'],
      [{ type: 'INCIDENT_UPDATED', incidentId: 'i' }, '/app/incidents/i'],
      [{ type: 'INCIDENT_MESSAGE' }, '/app/incidents'],
      [{ type: 'ALERT_TRIP_AVAILABLE', tripId: 't' }, '/app/trajet/t'],
      [{ type: 'BOOKING_ACCEPTED' }, null],
      [{ type: 'REVIEW_REQUEST', bookingId: 12 }, null],
      [{ type: 'INCONNU' }, null],
    ];
    for (const [data, expected] of cases) {
      const got = routeForNotification(data);
      expect(got, JSON.stringify(data)).toBe(expected);
      if (got) expect(pageExists(got), got).toBe(true);
    }
    expect(routeForNotification(undefined)).toBeNull();
  });
});

describe('Préférences de notification', () => {
  it('affiche types, canaux et plage silencieuse avec les valeurs reçues', () => {
    const html = prefsHtml(prefs);
    for (const s of ['Types de notification', 'Réservations', 'Canaux', 'Notifications sur le téléphone', 'SMS pour les événements importants', 'E-mail', 'Plage silencieuse', 'Ne pas me déranger la nuit', 'value="22:00"', 'value="07:00"', 'Heure du Bénin.', 'Enregistrer']) expect(html).toContain(s);
    expect(html.match(/aria-checked="false"/g)?.length ?? 0).toBeGreaterThanOrEqual(2); // paiements et SMS désactivés
  });

  it('sans plage silencieuse : pas de champs d’heure', () => {
    expect(prefsHtml({ ...prefs, quietHours: { enabled: false, start: '22:00', end: '07:00' } })).not.toContain('De (HH:MM)');
  });

  it('valide les heures', () => {
    expect(quietHoursError({ enabled: true, start: '22:00', end: '07:00' })).toBeNull();
    expect(quietHoursError({ enabled: true, start: '25:00', end: '07:00' })).toMatch(/Heures invalides/);
    expect(quietHoursError({ enabled: true, start: '22:00', end: 'abc' })).toMatch(/Heures invalides/);
    expect(quietHoursError({ enabled: false, start: 'x', end: 'y' })).toBeNull();
  });

  it('les pages se rendent', () => {
    expect(ListPage()).toBeTruthy();
    expect(PrefsPage()).toBeTruthy();
  });
});
