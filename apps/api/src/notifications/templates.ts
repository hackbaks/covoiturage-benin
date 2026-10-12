/** Textes des notifications (français). Rendu pur : testable, sans dépendance. */
export interface Rendered {
  title: string;
  body: string;
}

/** Événements pour lesquels un SMS de secours est autorisé si le push ne peut pas être livré. */
export const CRITICAL_TYPES = new Set([
  'BOOKING_ACCEPTED',
  'BOOKING_REJECTED',
  'BOOKING_CANCELLED',
  'TRIP_CANCELLED',
  'TRIP_REMINDER',
  'EMERGENCY_ALERT',
]);

type Payload = Record<string, unknown>;
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);

const TEMPLATES: Record<string, (p: Payload) => Rendered> = {
  BOOKING_REQUESTED: (p) => ({
    title: 'Nouvelle demande de place',
    body: `${str(p.passengerName, 'Un passager')} souhaite réserver ${p.seats ?? 1} place(s).`,
  }),
  BOOKING_ACCEPTED: () => ({ title: 'Réservation acceptée', body: 'Le conducteur a accepté votre demande.' }),
  BOOKING_REJECTED: () => ({ title: 'Demande refusée', body: "Le conducteur n'a pas pu accepter votre demande." }),
  BOOKING_EXPIRED: () => ({ title: 'Demande expirée', body: "Le conducteur n'a pas répondu à temps. Essayez un autre trajet." }),
  BOOKING_CANCELLED: (p) => ({
    title: 'Réservation annulée',
    body: p.by === 'DRIVER' ? 'Le conducteur a annulé la réservation.' : p.by === 'SYSTEM' ? 'La réservation a été annulée.' : 'Le passager a annulé sa réservation.',
  }),
  TRIP_CANCELLED: () => ({ title: 'Trajet annulé', body: 'Le conducteur a annulé ce trajet.' }),
  TRIP_REMINDER: (p) => ({ title: 'Départ bientôt', body: `Rappel : départ dans ${p.minutes ?? 60} minutes. Point de rendez-vous : ${str(p.pickup, 'voir le trajet')}.` }),
  TRIP_STARTED: () => ({ title: 'Trajet démarré', body: 'Votre trajet a commencé. Bon voyage !' }),
  REVIEW_REQUEST: () => ({ title: 'Comment était votre trajet ?', body: 'Laissez une évaluation pour aider la communauté.' }),
  NEW_MESSAGE: (p) => ({ title: 'Nouveau message', body: str(p.preview, 'Vous avez reçu un message.') }),
  DRIVER_VERIFIED: () => ({ title: 'Dossier validé', body: 'Vous pouvez maintenant publier des trajets.' }),
  DRIVER_TO_COMPLETE: (p) => ({ title: 'Dossier à compléter', body: str(p.note, 'Des pièces sont à fournir.') }),
  DRIVER_REJECTED: (p) => ({ title: 'Dossier refusé', body: str(p.note, 'Votre dossier conducteur a été refusé.') }),
  DOCUMENT_EXPIRING: (p) => ({ title: 'Document bientôt expiré', body: `Votre ${str(p.documentType, 'document')} expire bientôt. Mettez-le à jour.` }),
  DOCUMENT_EXPIRED: () => ({ title: 'Document expiré', body: 'Votre compte conducteur est suspendu tant que vos pièces ne sont pas à jour.' }),
  EMERGENCY_ALERT: () => ({ title: 'ALERTE URGENCE', body: 'Un utilisateur a déclenché une alerte. Ouvrez le back-office.' }),
  ALERT_TRIP_AVAILABLE: () => ({ title: 'Un trajet correspond à votre alerte', body: 'Un nouveau trajet compatible vient d’être publié.' }),
};

export function render(type: string, payload: Payload = {}): Rendered {
  const template = TEMPLATES[type];
  return template ? template(payload) : { title: 'Covoiturage Bénin', body: 'Vous avez une nouvelle notification.' };
}

/** Un SMS tient sur un seul segment : titre + corps, sans accents spéciaux imposés, tronqué à 160 caractères. */
export function toSms(r: Rendered): string {
  const text = `${r.title} : ${r.body}`;
  return text.length <= 160 ? text : `${text.slice(0, 157)}...`;
}
