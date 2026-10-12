// Format international E.164 (aligné sur la validation de l'API).
const E164 = /^\+[1-9]\d{7,14}$/;

export function isValidPhone(value: string): boolean {
  return E164.test(value.replace(/\s/g, ''));
}

/**
 * Convertit ce que tape l'utilisateur en numéro international, ou `null` si ce n'est pas un numéro béninois lisible.
 *
 * Depuis fin 2024 les numéros béninois ont 10 chiffres (préfixe « 01 » devant l'ancien numéro à 8 chiffres).
 * Formes acceptées : « +229 01 97 00 00 00 », « 00229 0197000000 », « 0197000000 », et l'ancien format à 8 chiffres
 * « 97000000 » (complété par le préfixe 01). Un numéro étranger doit être saisi avec son « + » complet.
 */
export function normalizePhone(input: string): string | null {
  const raw = input.replace(/[\s.\-()]/g, '');
  if (!raw) return null;
  if (raw.startsWith('+')) return isValidPhone(raw) ? raw : null;

  let digits = raw.replace(/\D/g, '');
  if (digits.length !== raw.length) return null; // lettres ou symboles
  if (digits.startsWith('00229')) digits = digits.slice(5);
  else if (digits.startsWith('229') && digits.length > 10) digits = digits.slice(3);

  if (digits.length === 10 && digits.startsWith('01')) return `+229${digits}`;
  if (digits.length === 8) return `+22901${digits}`;
  return null;
}

/** Affichage lisible : « +229 01 97 00 00 00 ». Les autres numéros sont renvoyés tels quels. */
export function formatPhone(e164: string): string {
  const m = /^\+229(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})$/.exec(e164);
  return m ? `+229 ${m[1]} ${m[2]} ${m[3]} ${m[4]} ${m[5]}` : e164;
}

/** « +229 01 •• •• •• 00 » : pour afficher son numéro sans l'exposer à un regard indiscret. */
export function maskPhone(e164: string): string {
  return e164.length < 6 ? e164 : `${e164.slice(0, 4)} •• •• •• ${e164.slice(-2)}`;
}
