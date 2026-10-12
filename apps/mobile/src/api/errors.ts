import { isAxiosError } from 'axios';

/**
 * Message lisible pour une erreur d'API. Jamais de trace technique : l'utilisateur doit comprendre quoi faire.
 * L'API renvoie soit une chaîne, soit une liste de messages de validation, soit `{ message, reasons }`.
 */
export function apiErrorMessage(error: unknown, fallback = "Une erreur est survenue. Réessayez dans un instant."): string {
  if (!isAxiosError(error)) return fallback;
  if (!error.response) {
    return error.code === 'ECONNABORTED' ? 'Le serveur met trop de temps à répondre. Réessayez.' : 'Pas de connexion. Vérifiez votre réseau et réessayez.';
  }
  const { status, data } = error.response as { status: number; data: unknown };
  const parts: string[] = [];
  if (data && typeof data === 'object') {
    const d = data as { message?: unknown; reasons?: unknown };
    if (Array.isArray(d.message)) parts.push(...d.message.filter((m): m is string => typeof m === 'string'));
    else if (typeof d.message === 'string') parts.push(d.message);
    if (Array.isArray(d.reasons)) parts.push(...d.reasons.filter((m): m is string => typeof m === 'string'));
  }
  const text = parts.join(' · ').trim();
  // Messages techniques de NestJS (« Forbidden », « ThrottlerException: Too Many Requests »…) : jamais montrés tels quels.
  const generic = /^(forbidden|not found|bad request|unauthorized|conflict|internal server error|too many requests|unprocessable entity)$|exception/i;
  if (text && !generic.test(text)) return text.slice(0, 250);
  return STATUS_MESSAGES[status] ?? fallback;
}

const STATUS_MESSAGES: Record<number, string> = {
  400: 'Les informations saisies sont incorrectes.',
  401: 'Votre session a expiré. Reconnectez-vous.',
  403: "Vous n'avez pas le droit de faire cela.",
  404: "Cet élément n'existe plus.",
  409: "Cette action n'est plus possible.",
  429: 'Trop de tentatives. Patientez un instant.',
  503: 'Le service est momentanément indisponible.',
};

export function httpStatus(error: unknown): number | null {
  return isAxiosError(error) ? (error.response?.status ?? null) : null;
}

/** Une erreur « réseau » (pas de réponse) mérite une nouvelle tentative automatique ; une réponse 4xx non. */
export function isRetryable(error: unknown): boolean {
  if (!isAxiosError(error)) return false;
  const status = error.response?.status;
  return !status || status >= 500;
}
