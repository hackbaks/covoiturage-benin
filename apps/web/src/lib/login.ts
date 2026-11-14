/** Durée avant de pouvoir redemander un code (identique au mobile). */
export const RESEND_SECONDS = 45;
/** Le numéro en cours de connexion reste dans l'onglet (sessionStorage), jamais dans l'adresse : l'historique et les journaux ne le voient pas. */
export const PHONE_KEY = 'cb_login_phone';

/**
 * Page où renvoyer l'utilisateur après la connexion. Seules les adresses de l'espace connecté sont acceptées :
 * un lien « ?retour=https://site-pirate » ne doit jamais faire sortir du site (redirection ouverte).
 */
export function safeReturn(value: string | null | undefined): string {
  if (!value || !value.startsWith('/app') || value.startsWith('/app//') || value.includes('\\') || value.startsWith('/app/connexion')) return '/app';
  if (value !== '/app' && !value.startsWith('/app/') && !value.startsWith('/app?')) return '/app';
  return value;
}

/** Ne garde que les chiffres, 6 au plus (le champ accepte les espaces collés depuis un SMS). */
export const onlyCodeDigits = (v: string): string => v.replace(/\D/g, '').slice(0, 6);

export function readPhone(storage: Pick<Storage, 'getItem'> | undefined): string | null {
  try {
    return storage?.getItem(PHONE_KEY) ?? null;
  } catch {
    return null;
  }
}

export function savePhone(storage: Pick<Storage, 'setItem'> | undefined, phone: string): void {
  try {
    storage?.setItem(PHONE_KEY, phone);
  } catch {
    /* stockage indisponible (navigation privée) : l'utilisateur redonnera son numéro */
  }
}

export function clearPhone(storage: Pick<Storage, 'removeItem'> | undefined): void {
  try {
    storage?.removeItem(PHONE_KEY);
  } catch {
    /* ignoré */
  }
}
