/**
 * Choix de l'utilisateur sur les cookies facultatifs.
 *
 * Aujourd'hui, le site n'installe QUE des cookies indispensables (session, sécurité, mémorisation de ce choix) : ils ne demandent
 * pas de consentement. Aucun cookie publicitaire ni de mesure d'audience n'existe. Ce module sert à ce qu'aucun traceur
 * facultatif ne puisse être ajouté plus tard sans passer par le choix de l'utilisateur : tout futur traceur doit appeler
 * `allowsOptional()` et ne rien déposer tant que la réponse n'est pas `true`.
 */
export const CONSENT_COOKIE = 'cb_consent';
/** À incrémenter quand la nature des cookies facultatifs change : le choix est alors redemandé. */
export const CONSENT_VERSION = 1;
/** Durée de mémorisation du choix : 6 mois, puis la question est reposée. */
export const CONSENT_MAX_AGE_SECONDS = 60 * 60 * 24 * 183;
/** Évènement navigateur pour rouvrir le bandeau (lien « Gérer mes cookies »). */
export const CONSENT_OPEN_EVENT = 'cb:open-consent';

export type ConsentChoice = 'accepted' | 'refused';
export interface Consent {
  v: number;
  choice: ConsentChoice;
  /** Date du choix (ISO), pour pouvoir prouver quand il a été exprimé. */
  at: string;
}

/** Lit le choix dans la chaîne `document.cookie` ; `null` si absent, illisible ou d'une ancienne version. */
export function readConsent(cookieHeader: string): Consent | null {
  const raw = cookieHeader
    .split(';')
    .map((p) => p.trim())
    .find((p) => p.startsWith(`${CONSENT_COOKIE}=`));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(decodeURIComponent(raw.slice(CONSENT_COOKIE.length + 1))) as Partial<Consent>;
    if (parsed.v !== CONSENT_VERSION) return null;
    if (parsed.choice !== 'accepted' && parsed.choice !== 'refused') return null;
    if (typeof parsed.at !== 'string' || Number.isNaN(Date.parse(parsed.at))) return null;
    return { v: parsed.v, choice: parsed.choice, at: parsed.at };
  } catch {
    return null;
  }
}

/** Valeur à écrire dans `document.cookie` pour mémoriser un choix (cookie indispensable, lisible par le navigateur). */
export function consentCookie(choice: ConsentChoice, now: Date, secure: boolean): string {
  const value = encodeURIComponent(JSON.stringify({ v: CONSENT_VERSION, choice, at: now.toISOString() } satisfies Consent));
  return `${CONSENT_COOKIE}=${value}; Max-Age=${CONSENT_MAX_AGE_SECONDS}; Path=/; SameSite=Lax${secure ? '; Secure' : ''}`;
}

/** Vrai seulement si l'utilisateur a explicitement accepté les cookies facultatifs. Sans choix ou après un refus : faux. */
export function allowsOptional(cookieHeader: string): boolean {
  return readConsent(cookieHeader)?.choice === 'accepted';
}
