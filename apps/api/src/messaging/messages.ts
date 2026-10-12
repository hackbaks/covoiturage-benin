/** Messages rapides proposés dans l'application (clé stable → texte). */
export const PREDEFINED_MESSAGES = {
  ARRIVED: 'Je suis arrivé(e) au point de rendez-vous.',
  WHERE: 'Où êtes-vous ?',
  LATE_5: 'Je serai en retard de 5 minutes.',
  LATE_10: 'Je serai en retard de 10 minutes.',
  ON_MY_WAY: 'Je suis en route.',
  CAN_YOU_WAIT: 'Pouvez-vous m’attendre quelques minutes ?',
  THANKS: 'Merci pour le trajet !',
} as const;

export type PredefinedKey = keyof typeof PREDEFINED_MESSAGES;
export const PREDEFINED_KEYS = Object.keys(PREDEFINED_MESSAGES) as PredefinedKey[];

export const MAX_BODY_LENGTH = 500;
export const MAX_MESSAGES_PER_MINUTE = 20;

/**
 * Masque les numéros de téléphone saisis dans un message libre (8 chiffres ou plus, avec
 * espaces, points ou tirets). Les échanges restent dans l'application tant que la rencontre
 * n'a pas eu lieu. Ce n'est pas une garantie absolue : un contournement délibéré reste possible.
 */
export function maskPhoneNumbers(text: string): string {
  return text.replace(/(?:\+?\d[\s.\-]?){8,}/g, '••••••••');
}

export function normalizeBody(raw: string): string {
  return maskPhoneNumbers(raw.replace(/\s+/g, ' ').trim());
}

/**
 * La messagerie est ouverte pour une demande en attente ou acceptée, puis 24 h après la fin du trajet.
 */
export function isChatOpen(
  booking: { status: string; completedAt: Date | null },
  trip: { status: string },
  now = new Date(),
): boolean {
  if (booking.status !== 'PENDING' && booking.status !== 'ACCEPTED') return false;
  if (booking.completedAt) return now.getTime() - booking.completedAt.getTime() <= 24 * 3_600_000;
  return trip.status !== 'COMPLETED' && trip.status !== 'CANCELLED';
}
