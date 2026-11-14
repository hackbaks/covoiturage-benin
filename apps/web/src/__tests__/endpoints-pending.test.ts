import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_NOTIFICATION_PREFERENCES, archiveNotification, createIncident, getIncident, getNotificationPreferences, incidentUploadUrl, listIncidents, listNotifications, markNotificationRead,
  markNotificationUnread, normalizeIncident, normalizeNotification, normalizeOffer, normalizePreferences, requestReplacementRefund, saveNotificationPreferences, searchAlternatives,
  sendIncidentMessage, toList, toPreferencesBody, transferReservation,
} from '@/lib/endpoints-pending';

describe('contrats non vérifiés : normalisation tolérante (repris des tests du mobile)', () => {
  it('accepte un tableau ou une page, ignore le reste', () => {
    expect(toList([1])).toEqual([1]);
    expect(toList({ items: [2] })).toEqual([2]);
    expect(toList({ offers: [3] })).toEqual([3]);
    expect(toList(null)).toEqual([]);
    expect(toList({ items: 'x' })).toEqual([]);
  });

  it('notification : titre et texte de repli, dates absentes', () => {
    expect(normalizeNotification(null)).toBeNull();
    expect(normalizeNotification({ type: 'X' })).toBeNull();
    const n = normalizeNotification({ id: 'n1', type: 'PAYMENT_CONFIRMED', payload: { title: 'Paiement', body: 'ok' }, readAt: '2026-01-01T00:00:00Z' });
    expect(n).toMatchObject({ id: 'n1', title: 'Paiement', body: 'ok', readAt: '2026-01-01T00:00:00Z', archivedAt: null });
    expect(normalizeNotification({ id: 'n2' })?.title).toBe('Notification');
  });

  it('préférences : valeurs par défaut si la réponse est inattendue', () => {
    expect(normalizePreferences(undefined)).toBe(DEFAULT_NOTIFICATION_PREFERENCES);
    const p = normalizePreferences({ mutedTypes: ['REVIEW', 3], allowPush: false, allowEmail: true, quietStartHour: 23, quietEndHour: 7 });
    expect(p.disabledTypes).toEqual(['REVIEW']);
    expect(p.channels).toEqual({ push: false, sms: true, email: true });
    expect(p.quietHours).toEqual({ enabled: true, start: '23:00', end: '07:00' });
    expect(toPreferencesBody(p)).toEqual({ allowPush: false, allowSms: true, allowEmail: true, mutedTypes: ['REVIEW'], quietStartHour: 23, quietEndHour: 7 });
  });

  it('plage silencieuse désactivée : heures nulles envoyées à l’API', () => {
    expect(toPreferencesBody(DEFAULT_NOTIFICATION_PREFERENCES)).toMatchObject({ quietStartHour: null, quietEndHour: null, allowEmail: false });
  });

  it('offre de remplacement : trajet imbriqué ou à plat, rejet sans trajet', () => {
    expect(normalizeOffer({})).toBeNull();
    expect(normalizeOffer('x')).toBeNull();
    const nested = normalizeOffer({ id: 'o1', status: 'OFFERED', trip: { id: 't9', originLabel: 'A', destinationLabel: 'B', departureAt: 'd', seatsAvailable: 2, fareXof: 0, driver: { firstName: 'Awa', rating: 4.5 } } });
    expect(nested).toMatchObject({ id: 'o1', tripId: 't9', seatsAvailable: 2, fareXof: 0, driverFirstName: 'Awa', driverRating: 4.5, status: 'OFFERED' });
    expect(normalizeOffer({ offerId: 'o7', tripId: 't2', status: 'WHATEVER', originLabel: 'A' })).toMatchObject({ id: 'o7', status: 'OFFERED', fareXof: null });
  });

  it('incident : les échanges de l’équipe (fromStaff) deviennent TEAM, les autres USER', () => {
    const i = normalizeIncident({ id: 'i1', description: 'Retard', messages: [{ id: 'm1', fromStaff: true, body: 'Reçu', createdAt: 'd1' }, { id: 'm2', body: 'Merci', createdAt: 'd2' }, 'x'] });
    expect(i.messages).toEqual([
      { id: 'm1', authorRole: 'TEAM', body: 'Reçu', createdAt: 'd1' },
      { id: 'm2', authorRole: 'USER', body: 'Merci', createdAt: 'd2' },
    ]);
    expect(normalizeIncident(null).description).toBe('');
    expect(normalizeIncident({ id: 'i2' }).messages).toBeUndefined();
  });
});

describe('Appels (notifications, incidents, remplacement)', () => {
  const fetchMock = vi.fn();
  const reply = (body: unknown) => fetchMock.mockImplementation(async () => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } }));
  beforeEach(() => {
    fetchMock.mockReset();
    reply({});
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());
  const last = () => fetchMock.mock.calls.at(-1) as [string, RequestInit];

  it('notifications : liste normalisée, lecture, non lu, archivage', async () => {
    reply({ items: [{ id: 'n1', title: 'Ok' }, { nope: true }] });
    expect(await listNotifications()).toHaveLength(1);
    expect(last()[0]).toBe('/relais/notifications');
    await markNotificationRead('n1');
    expect([last()[0], last()[1].method]).toEqual(['/relais/notifications/n1/read', 'POST']);
    await markNotificationUnread('n1');
    expect(last()[0]).toBe('/relais/notifications/n1/unread');
    await archiveNotification('n1');
    expect(last()[0]).toBe('/relais/notifications/n1/archive');
  });

  it('préférences : lecture normalisée, enregistrement au format de l’API', async () => {
    reply({ allowPush: false });
    expect((await getNotificationPreferences()).channels.push).toBe(false);
    await saveNotificationPreferences(DEFAULT_NOTIFICATION_PREFERENCES);
    expect([last()[0], last()[1].method]).toEqual(['/relais/notifications/preferences', 'PUT']);
    expect(JSON.parse(last()[1].body as string)).toMatchObject({ allowPush: true, quietStartHour: null });
  });

  it('incidents : création, liste, détail, message, pièce jointe', async () => {
    await createIncident({ category: 'LATE' as never, severity: 'LOW' as never, description: 'Retard' });
    expect([last()[0], last()[1].method]).toEqual(['/relais/incidents', 'POST']);
    reply([{ id: 'i1', description: 'a' }]);
    expect(await listIncidents()).toHaveLength(1);
    reply({ id: 'i1', description: 'a', messages: [] });
    expect((await getIncident('i1')).id).toBe('i1');
    expect(last()[0]).toBe('/relais/incidents/i1');
    await sendIncidentMessage('i1', 'Bonjour');
    expect(last()[0]).toBe('/relais/incidents/i1/message');
    expect(JSON.parse(last()[1].body as string)).toEqual({ body: 'Bonjour' });
    await incidentUploadUrl('image/png');
    expect(last()[0]).toBe('/relais/incidents/upload-url');
  });

  it('remplacement : trois offres au plus, transfert, remboursement', async () => {
    reply({ offers: [1, 2, 3, 4].map((n) => ({ offerId: `o${n}`, tripId: `t${n}` })) });
    expect(await searchAlternatives('b1')).toHaveLength(3);
    expect(last()[0]).toBe('/relais/trips/search-alternatives/b1');
    await transferReservation('b1', 'o1');
    expect([last()[0], JSON.parse(last()[1].body as string)]).toEqual(['/relais/reservations/b1/transfer', { offerId: 'o1' }]);
    await requestReplacementRefund('b1');
    expect([last()[0], last()[1].method]).toEqual(['/relais/reservations/b1/replacement-refund', 'POST']);
  });
});
