const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** Erreur levée quand un identifiant venant d'un lien profond n'est pas un UUID. */
export class InvalidIdError extends Error {
  constructor(what = 'identifiant') {
    super(`Lien invalide : ${what} incorrect.`);
    this.name = 'InvalidIdError';
  }
}

/**
 * Paramètre de route (un lien profond peut en fournir un tableau ou n'importe quel texte) :
 * renvoie l'UUID, ou `null` s'il est absent ou invalide.
 */
export function requireUuidParam(value: string | string[] | undefined): string | null {
  const v = Array.isArray(value) ? value[0] : value;
  return isUuid(v) ? v : null;
}

/** Garde de défense en profondeur avant d'interpoler un identifiant dans un chemin d'API. */
export function uuidSegment(id: string, what?: string): string {
  if (!isUuid(id)) throw new InvalidIdError(what);
  return id;
}
