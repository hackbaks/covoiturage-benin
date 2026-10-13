/**
 * Numéro affiché à l'équipe par défaut : indicatif et deux derniers chiffres seulement. Le numéro complet ne s'obtient
 * que par `POST /admin/users/:id/reveal-phone`, avec un motif, et chaque révélation est journalisée.
 */
export function maskPhoneForStaff(phone: string | null | undefined): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.replace(/\D/g, '').length < 6) return '••••';
  const prefix = digits.startsWith('+') ? digits.slice(0, 4) : '';
  return `${prefix} •• •• •• ${digits.slice(-2)}`.trim();
}
