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
  'PAYMENT_CONFIRMED',
  'PAYMENT_FAILED',
  'REFUND_DONE',
  'PAYOUT_RECEIVED',
  'PAYOUT_ACCOUNT_REQUIRED',
  'PAYOUT_ACCOUNT_CHANGED',
  'REPLACEMENT_NO_ALTERNATIVE',
]);

type Payload = Record<string, unknown>;
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const amount = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? `${Math.round(v)} FCFA` : 'Le montant');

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
  BOOKING_CONFIRMED: (p) => ({
    title: 'Nouveau passager',
    body: `${str(p.passengerName, 'Un passager')} a réservé ${p.seats ?? 1} place(s). Il reste ${typeof p.seatsLeft === 'number' ? p.seatsLeft : '?'} place(s) restante(s).`,
  }),
  TRIP_FULL: () => ({ title: 'Trajet complet', body: 'Toutes les places de votre trajet sont réservées : il est maintenant complet.' }),
  BOOKING_SEATS_CHANGED: (p) => ({
    title: 'Réservation modifiée',
    body: `Un passager est passé de ${p.from ?? '?'} à ${p.to ?? '?'} place(s) sur votre trajet.`,
  }),
  TRIP_CANCELLED: (p) => ({
    title: 'Trajet annulé',
    body: p.searching ? 'Le conducteur a annulé ce trajet. Nous cherchons des trajets de remplacement pour vous.' : 'Le conducteur a annulé ce trajet.',
  }),
  TRIP_REMINDER: (p) => ({ title: 'Départ bientôt', body: `Rappel : départ dans ${p.minutes ?? 60} minutes. Point de rendez-vous : ${str(p.pickup, 'voir le trajet')}.` }),
  TRIP_STARTED: () => ({ title: 'Trajet démarré', body: 'Votre trajet a commencé. Bon voyage !' }),
  REVIEW_REQUEST: () => ({ title: 'Comment était votre trajet ?', body: 'Laissez une évaluation pour aider la communauté.' }),
  NEW_MESSAGE: (p) => ({ title: 'Nouveau message', body: str(p.preview, 'Vous avez reçu un message.') }),
  DRIVER_VERIFIED: () => ({ title: 'Dossier validé', body: 'Vous pouvez maintenant publier des trajets.' }),
  DRIVER_TO_COMPLETE: (p) => ({ title: 'Dossier à compléter', body: str(p.note, 'Des pièces sont à fournir.') }),
  DRIVER_REJECTED: (p) => ({ title: 'Dossier refusé', body: str(p.note, 'Votre dossier conducteur a été refusé.') }),
  IDENTITY_VERIFIED: () => ({ title: 'Identité vérifiée', body: 'Votre badge « Identité vérifiée » est maintenant visible sur votre profil.' }),
  IDENTITY_REJECTED: (p) => ({ title: 'Identité non validée', body: `${str(p.note, 'Votre pièce a été refusée.')} Vous pouvez déposer un nouveau document.` }),
  VEHICLE_VERIFIED: () => ({ title: 'Véhicule vérifié', body: 'Votre véhicule porte désormais le badge « Véhicule vérifié ».' }),
  VEHICLE_REJECTED: (p) => ({ title: 'Véhicule non validé', body: str(p.note, 'La vérification de votre véhicule a été refusée.') }),
  DOCUMENT_EXPIRING: (p) => ({ title: 'Document bientôt expiré', body: `Votre ${str(p.documentType, 'document')} expire bientôt. Mettez-le à jour.` }),
  DOCUMENT_EXPIRED: () => ({ title: 'Document expiré', body: 'Votre compte conducteur est suspendu tant que vos pièces ne sont pas à jour.' }),
  EMERGENCY_ALERT: () => ({ title: 'ALERTE URGENCE', body: 'Un utilisateur a déclenché une alerte. Ouvrez le back-office.' }),
  PAYMENT_CONFIRMED: (p) => ({ title: 'Paiement confirmé', body: `Votre paiement de ${amount(p.amountXof)} est en sécurité. Le conducteur va répondre à votre demande.` }),
  PAYMENT_FAILED: (p) => ({ title: 'Paiement échoué', body: `${str(p.reason, 'Le paiement n’a pas abouti.')} Rien n’a été débité : vous pouvez réessayer.` }),
  PAYMENT_EXPIRED: () => ({ title: 'Paiement non effectué', body: 'Votre demande a expiré faute de paiement. Rien n’a été débité.' }),
  REFUND_DONE: (p) => ({ title: 'Remboursement effectué', body: `${amount(p.amountXof)} vous ont été remboursés sur votre compte Mobile Money.` }),
  PAYOUT_RECEIVED: (p) => ({ title: 'Reversement reçu', body: `${amount(p.amountXof)} ont été versés sur votre compte Mobile Money.` }),
  PAYOUT_ACCOUNT_CHANGED: () => ({ title: 'Numéro de reversement modifié', body: 'Votre numéro de reversement a été modifié. Si ce n’est pas vous, contactez le support tout de suite : vos reversements sont retenus pendant le délai de sécurité.' }),
  PAYOUT_ACCOUNT_REQUIRED: () => ({ title: 'Numéro de reversement à vérifier', body: 'Un reversement vous attend. Enregistrez et vérifiez votre numéro Mobile Money de reversement pour le recevoir.' }),
  PAYMENT_DISPUTED: () => ({ title: 'Paiement en litige', body: 'Le reversement est suspendu le temps de l’examen du dossier par notre équipe.' }),
  ALERT_TRIP_AVAILABLE: () => ({ title: 'Un trajet correspond à votre alerte', body: 'Un nouveau trajet compatible vient d’être publié.' }),
  REPLACEMENT_OFFERED: (p) => ({
    title: 'Votre trajet a été annulé, voici des alternatives',
    body: `${p.count ?? 1} trajet(s) de remplacement vous sont proposés. Choisissez-en un ou demandez le remboursement.`,
  }),
  REPLACEMENT_NO_ALTERNATIVE: () => ({ title: 'Aucun trajet alternatif trouvé', body: 'Aucun trajet alternatif trouvé, remboursement en cours.' }),
  REPLACEMENT_REFUND: (p) => ({ title: 'Remboursement en cours', body: `${amount(p.amountXof)} vous sont remboursés (aucun remplacement retenu).` }),
  REPLACEMENT_TRANSFERRED: () => ({ title: 'Réservation transférée', body: 'Votre réservation a été transférée sur le trajet de remplacement.' }),
  REPLACEMENT_TOPUP_DONE: (p) => ({ title: 'Complément payé', body: `${amount(p.amountXof)} ont été ajoutés à votre paiement, avec votre accord.` }),
  BOOKING_TRANSFERRED_IN: () => ({ title: 'Nouveau passager', body: 'Un passager dont le trajet a été annulé vous a rejoint (réservation confirmée).' }),
  BOOKING_TRANSFERRED_OUT: () => ({ title: 'Passager transféré', body: 'Le passager de votre trajet annulé a été transféré sur un autre trajet.' }),
  INCIDENT_RECEIVED: () => ({ title: 'Incident enregistré', body: 'Nous avons bien reçu votre signalement. Vous serez informé de son avancement.' }),
  INCIDENT_UPDATED: (p) => ({ title: 'Suivi de votre incident', body: `Statut : ${INCIDENT_STATUS_LABELS[str(p.status)] ?? 'mis à jour'}.` }),
  INCIDENT_MESSAGE: () => ({ title: 'Nouveau message sur votre incident', body: 'Un message a été ajouté à votre dossier.' }),
  INCIDENT_STAFF_ALERT: () => ({ title: 'Incident à traiter', body: 'Un nouvel incident est à examiner dans le back-office.' }),
  FREEZE_PATTERN_ALERT: () => ({ title: 'Gels de fonds répétés', body: 'Un conducteur cumule plusieurs gels de fonds sur 30 jours : vérifiez s’il s’agit d’un abus.' }),
  INCIDENT_ESCALATED: () => ({ title: 'Incident escaladé', body: 'Un incident a été escaladé et demande votre attention.' }),
  ADMIN_MESSAGE: (p) => ({ title: str(p.title, 'Message de l’équipe').slice(0, 80), body: str(p.body, '').slice(0, 300) }),
};

const INCIDENT_STATUS_LABELS: Record<string, string> = {
  OPEN: 'reçu',
  WAITING_DETAILS: 'en attente de précisions de votre part',
  IN_REVIEW: 'en cours d’examen',
  RESOLVED: 'résolu',
  DISMISSED: 'classé sans suite',
};

/** Tous les types de notification connus. */
export const TEMPLATE_TYPES: string[] = Object.keys(TEMPLATES);

export function render(type: string, payload: Payload = {}): Rendered {
  const template = TEMPLATES[type];
  return template ? template(payload) : { title: 'Covoiturage Bénin', body: 'Vous avez une nouvelle notification.' };
}

/** Un SMS tient sur un seul segment : titre + corps, sans accents spéciaux imposés, tronqué à 160 caractères. */
export function toSms(r: Rendered): string {
  const text = `${r.title} : ${r.body}`;
  return text.length <= 160 ? text : `${text.slice(0, 157)}...`;
}
