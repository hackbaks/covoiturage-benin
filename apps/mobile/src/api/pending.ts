import type { AxiosInstance } from 'axios';
import { uuidSegment } from '../lib/ids';
import { apiClient } from './instance';
import type { AppNotification, Incident, IncidentCategory, IncidentMessage, IncidentSeverity, NotificationPreferences, PresignedUpload, ReplacementOffer } from './types';

/**
 * CONTRATS ALIGNÉS sur les contrôleurs de apps/api (notifications, incidents, remplacement) ; les formes de réponse restent normalisées ici pour limiter l'impact d'un changement.
 */
const h = (): AxiosInstance => apiClient().http;
const data = <T>(p: Promise<{ data: T }>) => p.then((r) => r.data);
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object';
const str = (v: unknown, fallback = ''): string => (typeof v === 'string' ? v : fallback);

/** Accepte un tableau, une page `{ items }` ou une réponse `{ offers }`. */
export function toList(raw: unknown): unknown[] {
  if (Array.isArray(raw)) return raw;
  if (isObj(raw) && Array.isArray(raw.items)) return raw.items;
  if (isObj(raw) && Array.isArray(raw.offers)) return raw.offers;
  return [];
}

export function normalizeNotification(raw: unknown): AppNotification | null {
  if (!isObj(raw) || typeof raw.id !== 'string') return null;
  // L'API renvoie les données utiles dans `data` (centre de notifications) ; `payload` reste accepté.
  const payload = isObj(raw.data) ? raw.data : isObj(raw.payload) ? raw.payload : {};
  return {
    id: raw.id,
    type: str(raw.type, 'GENERIC'),
    title: str(raw.title, str(payload.title, 'Notification')),
    body: str(raw.body, str(payload.body)),
    payload,
    readAt: typeof raw.readAt === 'string' ? raw.readAt : null,
    archivedAt: typeof raw.archivedAt === 'string' ? raw.archivedAt : null,
    createdAt: str(raw.createdAt, new Date(0).toISOString()),
  };
}

// ---- Notifications
export const listNotifications = async (): Promise<AppNotification[]> =>
  toList(await data<unknown>(h().get('/notifications'))).map(normalizeNotification).filter((n): n is AppNotification => n !== null);
export const markNotificationRead = (id: string) => h().post(`/notifications/${uuidSegment(id)}/read`);
export const markNotificationUnread = (id: string) => h().post(`/notifications/${uuidSegment(id)}/unread`);
export const archiveNotification = (id: string) => h().post(`/notifications/${uuidSegment(id)}/archive`);

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  disabledTypes: [],
  channels: { push: true, sms: true, email: false },
  quietHours: { enabled: false, start: '22:00', end: '07:00' },
};

const hourLabel = (v: unknown, fallback: string): string => (typeof v === 'number' && v >= 0 && v <= 23 ? `${String(v).padStart(2, '0')}:00` : fallback);
const hourOf = (label: string): number => Math.min(23, Math.max(0, parseInt(label.slice(0, 2), 10) || 0));

/** Convertit la réponse de l'API (allowPush, mutedTypes, quietStartHour…) vers le modèle de l'écran. */
export function normalizePreferences(raw: unknown): NotificationPreferences {
  const base = DEFAULT_NOTIFICATION_PREFERENCES;
  if (!isObj(raw)) return base;
  const quiet = typeof raw.quietStartHour === 'number' && typeof raw.quietEndHour === 'number';
  return {
    disabledTypes: Array.isArray(raw.mutedTypes) ? raw.mutedTypes.filter((t): t is string => typeof t === 'string') : base.disabledTypes,
    channels: { push: raw.allowPush !== false, sms: raw.allowSms !== false, email: raw.allowEmail === true },
    quietHours: { enabled: quiet, start: hourLabel(raw.quietStartHour, base.quietHours.start), end: hourLabel(raw.quietEndHour, base.quietHours.end) },
  };
}
/** Convertit le modèle de l'écran vers le corps attendu par `PUT /notifications/preferences`. */
export const toPreferencesBody = (p: NotificationPreferences) => ({
  allowPush: p.channels.push,
  allowSms: p.channels.sms,
  allowEmail: p.channels.email,
  mutedTypes: p.disabledTypes,
  quietStartHour: p.quietHours.enabled ? hourOf(p.quietHours.start) : null,
  quietEndHour: p.quietHours.enabled ? hourOf(p.quietHours.end) : null,
});
export const getNotificationPreferences = async () => normalizePreferences(await data<unknown>(h().get('/notifications/preferences')));
export const saveNotificationPreferences = (p: NotificationPreferences) => data<unknown>(h().put('/notifications/preferences', toPreferencesBody(p)));

// ---- Incidents
export interface NewIncident {
  category: IncidentCategory;
  severity: IncidentSeverity;
  description: string;
  bookingId?: string;
  tripId?: string;
  /** Clés de stockage des pièces jointes (voir incidentUploadUrl). */
  attachments?: string[];
}
export const createIncident = (i: NewIncident) => data<Incident>(h().post('/incidents', i));
/** L'API renvoie les échanges avec `fromStaff` ; l'écran attend `authorRole`. */
export function normalizeIncident(raw: unknown): Incident {
  const r = (isObj(raw) ? raw : {}) as Record<string, unknown>;
  const messages = Array.isArray(r.messages)
    ? r.messages.filter(isObj).map((m) => ({
        id: str(m.id),
        authorRole: (m.fromStaff === true || m.authorRole === 'TEAM' ? 'TEAM' : 'USER') as IncidentMessage['authorRole'],
        body: str(m.body),
        createdAt: str(m.createdAt),
      }))
    : undefined;
  return { ...(r as unknown as Incident), description: str(r.description), messages };
}
export const listIncidents = async () => toList(await data<unknown>(h().get('/incidents'))).map(normalizeIncident);
export const getIncident = async (id: string) => normalizeIncident(await data<unknown>(h().get(`/incidents/${uuidSegment(id)}`)));
export const sendIncidentMessage = (id: string, body: string) => data<unknown>(h().post(`/incidents/${uuidSegment(id)}/message`, { body }));

export const incidentUploadUrl = (contentType: 'image/jpeg' | 'image/png' | 'application/pdf') => data<PresignedUpload>(h().post('/incidents/upload-url', { contentType }));

// ---- Remplacement d'un trajet annulé
export function normalizeOffer(raw: unknown): ReplacementOffer | null {
  if (!isObj(raw)) return null;
  const trip = isObj(raw.trip) ? raw.trip : raw;
  const tripId = str(raw.tripId, str(trip.id));
  if (!tripId) return null;
  const driver = isObj(trip.driver) ? trip.driver : {};
  return {
    id: str(raw.offerId, str(raw.id, tripId)),
    tripId,
    status: (['OFFERED', 'ACCEPTED', 'DECLINED', 'EXPIRED'].includes(str(raw.status)) ? raw.status : 'OFFERED') as ReplacementOffer['status'],
    originLabel: str(trip.originLabel),
    destinationLabel: str(trip.destinationLabel),
    departureAt: str(trip.departureAt),
    seatsAvailable: typeof trip.seatsAvailable === 'number' ? trip.seatsAvailable : 0,
    fareXof: typeof trip.fareXof === 'number' ? trip.fareXof : null,
    driverFirstName: typeof driver.firstName === 'string' ? driver.firstName : null,
    driverRating: typeof driver.rating === 'number' ? driver.rating : null,
  };
}

export const searchAlternatives = async (bookingId: string): Promise<ReplacementOffer[]> =>
  toList(await data<unknown>(h().get(`/trips/search-alternatives/${uuidSegment(bookingId)}`))).map(normalizeOffer).filter((o): o is ReplacementOffer => o !== null).slice(0, 3);
/** POST /reservations/:id/transfer { offerId } : bascule la réservation (un complément éventuel exige un consentement explicite). */
export const transferReservation = (bookingId: string, offerId: string) => data<unknown>(h().post(`/reservations/${uuidSegment(bookingId)}/transfer`, { offerId }));
/** POST /reservations/:id/replacement-refund : remboursement intégral à la place d'un trajet de remplacement. */
export const requestReplacementRefund = (bookingId: string) => data<unknown>(h().post(`/reservations/${uuidSegment(bookingId)}/replacement-refund`));
