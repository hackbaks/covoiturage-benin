const asId = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/**
 * Vers quelle page mener un clic sur une notification (null = rien de précis). Les identifiants viennent de la charge utile :
 * toute valeur absente ou mal typée donne `null`, jamais une erreur. Mêmes cas que `notificationRoute.ts` du mobile ; les
 * cas dont la page web n'existe pas encore (messages) restent à `null` jusqu'à leur ajout.
 */
export function routeForNotification(data: Record<string, unknown> | undefined): string | null {
  const bookingId = asId(data?.bookingId);
  const tripId = asId(data?.tripId);
  const incidentId = asId(data?.incidentId);
  switch (data?.type) {
    case 'REVIEW_REQUEST':
      return bookingId ? `/app/avis/${bookingId}` : null;
    case 'TRIP_CANCELLED':
      // Passager : sa réservation ; conducteur : son trajet.
      if (bookingId) return `/app/remplacement/${bookingId}`;
      return tripId ? `/app/conduire/trajet/${tripId}` : null;
    case 'REPLACEMENT_OFFERED':
      return bookingId ? `/app/remplacement/${bookingId}` : null;
    case 'BOOKING_REQUESTED':
      return tripId ? `/app/conduire/trajet/${tripId}` : null;
    case 'PAYMENT_FAILED':
    case 'PAYMENT_EXPIRED':
      return bookingId ? `/app/paiement/${bookingId}` : null;
    case 'PAYMENT_CONFIRMED':
    case 'BOOKING_ACCEPTED':
    case 'BOOKING_REJECTED':
    case 'BOOKING_CANCELLED':
    case 'BOOKING_EXPIRED':
    case 'BOOKING_SEATS_CHANGED':
    case 'TRIP_REMINDER':
    case 'TRIP_STARTED':
      return bookingId ? `/app/reservation/${bookingId}` : null;
    case 'REFUND_DONE':
      return '/app/transactions';
    case 'PAYOUT_RECEIVED':
    case 'PAYMENT_DISPUTED':
      return '/app/reversements';
    case 'IDENTITY_VERIFIED':
    case 'IDENTITY_REJECTED':
      return '/app/identite';
    case 'VEHICLE_VERIFIED':
    case 'VEHICLE_REJECTED':
      return '/app/conduire/vehicules';
    case 'INCIDENT_UPDATED':
    case 'INCIDENT_MESSAGE':
      return incidentId ? `/app/incidents/${incidentId}` : '/app/incidents';
    case 'ALERT_TRIP_AVAILABLE':
      return tripId ? `/app/trajet/${tripId}` : null;
    default:
      return null;
  }
}
