export interface NotificationTarget {
  pathname: string;
  params?: Record<string, string>;
}

const asId = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/**
 * Vers quel écran mener un appui sur une notification (null = rien de précis). Les identifiants viennent de la charge utile
 * de la notification : toute valeur absente ou mal typée donne `null`, jamais une erreur.
 */
export function routeForNotification(data: Record<string, unknown> | undefined): NotificationTarget | null {
  const bookingId = asId(data?.bookingId);
  const tripId = asId(data?.tripId);
  const incidentId = asId(data?.incidentId);
  switch (data?.type) {
    case 'NEW_MESSAGE':
      return bookingId ? { pathname: '/chat/[bookingId]', params: { bookingId } } : null;
    case 'REVIEW_REQUEST':
      return bookingId ? { pathname: '/review/[bookingId]', params: { bookingId } } : null;
    case 'TRIP_CANCELLED':
      // Passager : propositions de remplacement ; conducteur : son trajet.
      if (bookingId) return { pathname: '/replacement/[bookingId]', params: { bookingId } };
      return tripId ? { pathname: '/driver/trip/[id]', params: { id: tripId } } : null;
    case 'REPLACEMENT_OFFERED':
      return bookingId ? { pathname: '/replacement/[bookingId]', params: { bookingId } } : null;
    case 'BOOKING_REQUESTED':
      return tripId ? { pathname: '/driver/trip/[id]', params: { id: tripId } } : null;
    case 'PAYMENT_FAILED':
    case 'PAYMENT_EXPIRED':
      return bookingId ? { pathname: '/payment/[bookingId]', params: { bookingId } } : null;
    case 'PAYMENT_CONFIRMED':
    case 'BOOKING_ACCEPTED':
    case 'BOOKING_REJECTED':
    case 'BOOKING_CANCELLED':
    case 'BOOKING_EXPIRED':
    case 'BOOKING_SEATS_CHANGED':
    case 'TRIP_REMINDER':
    case 'TRIP_STARTED':
      return bookingId ? { pathname: '/booking/[id]', params: { id: bookingId } } : null;
    case 'REFUND_DONE':
      return { pathname: '/transactions' };
    case 'PAYOUT_RECEIVED':
    case 'PAYMENT_DISPUTED':
      return { pathname: '/payouts' };
    case 'IDENTITY_VERIFIED':
    case 'IDENTITY_REJECTED':
      return { pathname: '/identity' };
    case 'VEHICLE_VERIFIED':
    case 'VEHICLE_REJECTED':
      return { pathname: '/driver/vehicles' };
    case 'INCIDENT_UPDATED':
    case 'INCIDENT_MESSAGE':
      return incidentId ? { pathname: '/incident/[id]', params: { id: incidentId } } : { pathname: '/incident' };
    case 'ALERT_TRIP_AVAILABLE':
      return tripId ? { pathname: '/trip/[id]', params: { id: tripId } } : null;
    default:
      return null;
  }
}
