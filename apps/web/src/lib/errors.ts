/**
 * Message lisible pour une réponse d'erreur de l'API. Jamais de trace technique : l'utilisateur doit comprendre quoi faire.
 * L'API renvoie soit une chaîne, soit une liste de messages de validation, soit `{ message, reasons }`.
 */
const STATUS_MESSAGES: Record<number, string> = {
  400: 'Les informations saisies sont incorrectes.',
  401: 'Votre session a expiré. Reconnectez-vous.',
  403: "Vous n'avez pas le droit de faire cela.",
  404: "Cet élément n'existe plus.",
  409: "Cette action n'est plus possible.",
  429: 'Trop de tentatives. Patientez un instant.',
  502: 'Le serveur est injoignable. Vérifie ta connexion puis réessaie.',
  503: 'Le service est momentanément indisponible.',
  504: 'Le serveur met trop de temps à répondre. Réessaie.',
};

const FALLBACK = 'Une erreur est survenue. Réessayez dans un instant.';
// Messages techniques de NestJS (« Forbidden », « ThrottlerException: Too Many Requests »…) : jamais montrés tels quels.
const GENERIC = /^(forbidden|not found|bad request|unauthorized|conflict|internal server error|too many requests|unprocessable entity)$|exception/i;

export function messageFromBody(status: number, data: unknown, fallback = FALLBACK): string {
  const parts: string[] = [];
  if (data && typeof data === 'object') {
    const d = data as { message?: unknown; reasons?: unknown };
    if (Array.isArray(d.message)) parts.push(...d.message.filter((m): m is string => typeof m === 'string'));
    else if (typeof d.message === 'string') parts.push(d.message);
    if (Array.isArray(d.reasons)) parts.push(...d.reasons.filter((m): m is string => typeof m === 'string'));
  }
  const text = parts.join(' · ').trim();
  if (text && !GENERIC.test(text)) return text.slice(0, 250);
  return STATUS_MESSAGES[status] ?? fallback;
}

/** Erreur d'une requête vers le relais : porte le statut HTTP (0 = pas de réponse). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const NETWORK_MESSAGE = 'Pas de connexion. Vérifiez votre réseau et réessayez.';
export const TIMEOUT_MESSAGE = 'Le serveur met trop de temps à répondre. Réessayez.';

/** Texte à afficher pour n'importe quelle erreur levée par le client. */
export function errorMessage(error: unknown, fallback = FALLBACK): string {
  return error instanceof ApiError ? error.message : fallback;
}

/** Une erreur réseau ou 5xx mérite une nouvelle tentative ; une réponse 4xx non. */
export function isRetryable(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 0 || error.status >= 500);
}
