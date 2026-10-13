/** Numéro de paiement : chiffres uniquement, avec indicatif facultatif (Bénin : +229, 8 ou 10 chiffres). */
const PHONE_PATTERN = /^\+?[0-9]{8,15}$/;

export function isValidPaymentPhone(phone: string): boolean {
  return PHONE_PATTERN.test(phone.replace(/[\s.-]/g, ''));
}

/** Seuls les 4 derniers chiffres sont conservés : le numéro complet n'est jamais stocké ni journalisé. */
export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  const tail = digits.slice(-4);
  return `${'*'.repeat(Math.max(0, digits.length - 4))}${tail}`;
}
