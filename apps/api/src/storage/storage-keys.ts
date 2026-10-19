const FILE_NAME = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(?:jpg|png|pdf)';
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Vrai si la clé a exactement la forme produite par nos URL d'envoi : `<espace>/<segments…>/<uuid>.<jpg|png|pdf>`.
 * Un simple contrôle de préfixe laisserait passer `identity/<id>/../autre` ou des sous-dossiers imprévus.
 * Exemples : `isOwnedStorageKey(key, 'identity', userId)`, `isOwnedStorageKey(key, 'vehicles', userId, vehicleId)`.
 */
export function isOwnedStorageKey(key: string, ...segments: string[]): boolean {
  if (typeof key !== 'string' || segments.some((s) => !s || s.includes('/'))) return false;
  return new RegExp(`^${segments.map(escape).join('/')}/${FILE_NAME}$`).test(key);
}
