import { LEGAL_TEXTS, type LegalSlug } from '@/data/legal';
import { API_URL } from './api-url';

/** Un paragraphe contenant « [ … ] » est un champ encore à compléter : le texte ne peut pas être présenté comme définitif. */
export const hasPlaceholders = (paragraphs: readonly string[]): boolean => paragraphs.some((p) => /\[[^\]\n]{3,}\]/.test(p));

/** Vrai quand l'exploitant a déclaré les textes validés par un professionnel (même variable que l'API : LEGAL_TEXTS_VALIDATED). */
export const textsValidated = (env: Record<string, string | undefined> = process.env): boolean => env.LEGAL_TEXTS_VALIDATED === 'true';

const DOCUMENT: Record<LegalSlug, string> = { conditions: 'TERMS', confidentialite: 'PRIVACY', charte: 'DRIVER_CHARTER' };

export interface SiteLegal {
  title: string;
  version: string;
  paragraphs: readonly string[];
  /** Validé par un professionnel ET sans champ à compléter. Sinon la page porte le bandeau « Version provisoire ». */
  validated: boolean;
  /** `api` : texte courant de l'API (source unique, celle que l'application fait accepter) ; `copie` : copie locale de secours. */
  source: 'api' | 'copie';
}

/**
 * Texte d'une page juridique du site. La source unique est l'API (`GET /legal`, apps/api/src/legal/legal.constants.ts) : le texte affiché
 * sur le site est celui que l'utilisateur accepte dans l'application. Si l'API est injoignable, la copie locale prend le relais et la page
 * reste « provisoire ».
 */
export async function loadSiteLegal(slug: LegalSlug, doFetch: typeof fetch = fetch): Promise<SiteLegal> {
  try {
    const res = await doFetch(`${API_URL}/legal`, { cache: 'no-store', signal: AbortSignal.timeout(3000) });
    if (res.ok) {
      const list: unknown = await res.json();
      const t = Array.isArray(list) ? (list as Array<Record<string, unknown>>).find((x) => x.document === DOCUMENT[slug]) : undefined;
      if (t && typeof t.title === 'string' && typeof t.version === 'string' && Array.isArray(t.paragraphs) && t.paragraphs.every((p) => typeof p === 'string')) {
        const paragraphs = t.paragraphs as string[];
        return { title: t.title, version: t.version, paragraphs, validated: t.validated === true && !hasPlaceholders(paragraphs), source: 'api' };
      }
    }
  } catch {
    /* API injoignable : copie locale */
  }
  const local = LEGAL_TEXTS[slug];
  return { title: local.title, version: local.version, paragraphs: local.paragraphs, validated: false, source: 'copie' };
}
