/**
 * Message affiché après une action. Transporté par un cookie court (30 s), jamais par l'URL.
 * Il ne contient aucun secret (simple texte d'interface) : il peut donc être effacé par le navigateur
 * lui-même une fois affiché (voir FlashView), ce qu'un cookie httpOnly interdirait.
 */
export const FLASH_COOKIE = 'cb_flash';
export const FLASH_MAX_AGE = 30;

export interface Flash {
  type: 'ok' | 'err';
  text: string;
  /** Identifie le message : un nouveau message remplace l'ancien même sur la même page. */
  id?: string;
}

export function encodeFlash(flash: Flash): string {
  return encodeURIComponent(
    JSON.stringify({ type: flash.type, text: flash.text.slice(0, 300), id: flash.id ?? Math.random().toString(36).slice(2, 10), t: Date.now() }),
  );
}

export function decodeFlash(raw: string | undefined, now = Date.now()): Flash | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(decodeURIComponent(raw)) as Partial<Flash> & { t?: number };
    if (typeof v.t === 'number' && now - v.t > FLASH_MAX_AGE * 1000) return null; // périmé
    if ((v.type === 'ok' || v.type === 'err') && typeof v.text === 'string' && v.text) {
      return { type: v.type, text: v.text.slice(0, 300), id: typeof v.id === 'string' ? v.id : undefined };
    }
  } catch {
    // cookie altéré : ignoré
  }
  return null;
}
