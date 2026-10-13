/**
 * Numéro masqué par défaut dans les nouvelles pages (spécification du back-office) : on ne garde que l'indicatif
 * et les deux derniers chiffres. Un numéro illisible est entièrement masqué plutôt qu'affiché tel quel.
 */
export function maskPhone(phone: string | null | undefined): string {
  if (!phone) return '—';
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.replace(/\D/g, '').length < 6) return '••••';
  const prefix = digits.startsWith('+') ? digits.slice(0, 4) : '';
  return `${prefix} •• •• •• ${digits.slice(-2)}`.trim();
}
