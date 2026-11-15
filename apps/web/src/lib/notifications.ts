import type { AppNotification, NotificationPreferences } from './api-types';
import { parseHm } from './search';

export const isUnread = (n: AppNotification) => n.readAt === null;

/** Valide la plage silencieuse « HH:MM » → « HH:MM » ; renvoie un message d'erreur ou null. */
export function quietHoursError(q: NotificationPreferences['quietHours']): string | null {
  if (!q.enabled) return null;
  return parseHm(q.start) === null || parseHm(q.end) === null ? 'Heures invalides. Exemple : 22:00 et 07:00.' : null;
}

/** Notifications affichées : non archivées, et non lues seulement si le filtre le demande. */
export const visibleNotifications = (all: AppNotification[], filter: 'all' | 'unread'): AppNotification[] =>
  all.filter((n) => n.archivedAt === null && (filter === 'all' || isUnread(n)));
