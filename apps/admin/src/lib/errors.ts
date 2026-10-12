/**
 * Extrait un message lisible d'une réponse d'erreur de l'API (NestJS) : chaîne, liste de messages de
 * validation, ou objet `{ message, reasons }`. Ne renvoie jamais de trace technique.
 */
export function messageOf(body: unknown, fallback = "Une erreur est survenue. Réessayez."): string {
  if (typeof body === 'string' && body.trim()) return body.slice(0, 300);
  if (body && typeof body === 'object') {
    const b = body as { message?: unknown; reasons?: unknown };
    const parts: string[] = [];
    if (Array.isArray(b.message)) parts.push(...b.message.filter((m): m is string => typeof m === 'string'));
    else if (typeof b.message === 'string') parts.push(b.message);
    if (Array.isArray(b.reasons)) parts.push(...b.reasons.filter((m): m is string => typeof m === 'string'));
    const text = parts.join(' · ').trim();
    if (text) return text.slice(0, 300);
  }
  return fallback;
}

const STATUS_MESSAGES: Record<number, string> = {
  400: 'Requête invalide.',
  403: "Vous n'avez pas les droits nécessaires pour cette action.",
  404: 'Élément introuvable.',
  409: "Cette action n'est plus possible dans l'état actuel.",
  429: 'Trop de demandes. Patientez un instant.',
  503: 'Service momentanément indisponible.',
};

/** Message affiché pour une erreur : celui de l'API s'il est exploitable, sinon un message générique du statut. */
export function errorMessage(status: number, body: unknown): string {
  const fromApi = messageOf(body, '');
  // « Forbidden » / « Not Found » bruts de NestJS ne disent rien à l'utilisateur.
  if (fromApi && !/^(forbidden|not found|bad request|unauthorized|conflict|internal server error|too many requests)$|exception/i.test(fromApi)) return fromApi;
  return STATUS_MESSAGES[status] ?? "Une erreur est survenue. Réessayez.";
}
