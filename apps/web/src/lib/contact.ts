import { API_URL } from './api-url';
import { messageFromBody, NETWORK_MESSAGE } from './errors';
import { isSameOrigin } from './session';

export const CONTACT_TOPICS = [
  { value: 'question', label: 'Question' },
  { value: 'signalement', label: 'Signalement' },
  { value: 'donnees', label: 'Mes données personnelles' },
  { value: 'autre', label: 'Autre' },
] as const;

export interface ContactValues {
  name: string;
  contact: string;
  topic: string;
  message: string;
  /** Champ piège (invisible) : doit rester vide. */
  website?: string;
}

/** Vérifie les champs avant l'envoi (mêmes bornes que l'API) ; renvoie le message d'erreur à afficher, ou `null`. */
export function contactError(v: ContactValues): string | null {
  if (v.name.trim().length < 2) return 'Indiquez votre nom.';
  if (v.contact.trim().length < 3) return 'Indiquez une adresse e-mail ou un numéro pour vous répondre.';
  if (!CONTACT_TOPICS.some((t) => t.value === v.topic)) return 'Choisissez un sujet.';
  const m = v.message.trim().length;
  if (m < 10) return 'Votre message est trop court (10 caractères au moins).';
  if (m > 2000) return 'Votre message est trop long (2 000 caractères au plus).';
  return null;
}

export type ContactResult = { ok: true } | { ok: false; status: number; message: string };

/** Envoi côté serveur du site : vérifie l'origine (formulaire du site seulement), transmet l'IP du visiteur à l'API pour sa limite de débit. */
export async function sendContact(input: Partial<ContactValues> & { origin: string | null; host: string | null; clientIp?: string | null }, doFetch: typeof fetch = fetch): Promise<ContactResult> {
  if (!isSameOrigin(input.origin, input.host)) return { ok: false, status: 403, message: 'Requête refusée.' };
  const values: ContactValues = { name: String(input.name ?? ''), contact: String(input.contact ?? ''), topic: String(input.topic ?? ''), message: String(input.message ?? ''), website: String(input.website ?? '') };
  const invalid = values.website ? null : contactError(values);
  if (invalid) return { ok: false, status: 400, message: invalid };
  try {
    const res = await doFetch(`${API_URL}/contact`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(input.clientIp ? { 'X-Forwarded-For': input.clientIp } : {}) },
      body: JSON.stringify({ name: values.name.trim(), contact: values.contact.trim(), topic: values.topic, message: values.message.trim(), ...(values.website ? { website: values.website } : {}) }),
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) return { ok: true };
    const data: unknown = await res.json().catch(() => null);
    return { ok: false, status: res.status, message: res.status === 429 ? 'Trop de messages envoyés. Réessayez dans une heure.' : messageFromBody(res.status, data) };
  } catch {
    return { ok: false, status: 503, message: NETWORK_MESSAGE };
  }
}
