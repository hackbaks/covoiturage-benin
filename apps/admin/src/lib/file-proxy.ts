/**
 * Relais des pièces sensibles (pièce d'identité, photos et justificatifs de véhicule).
 * Le navigateur ne reçoit jamais le lien signé du stockage : le serveur le télécharge puis relaie le fichier, ce qui
 * garde la politique CSP stricte (`img-src 'self'`) et fait de chaque affichage une consultation journalisée par l'API.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (v: string | null | undefined): v is string => !!v && UUID.test(v);

/** Seuls des liens http(s) sont suivis (pas de `file:`, `data:`, `javascript:`…). */
export function isSafeFileUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Types de fichiers relayés en ligne ; tout le reste est servi en téléchargement neutre. */
const INLINE_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];

export function relayedContentType(upstream: string | null | undefined): { type: string; inline: boolean } {
  const base = (upstream ?? '').split(';')[0].trim().toLowerCase();
  return INLINE_TYPES.includes(base) ? { type: base, inline: true } : { type: 'application/octet-stream', inline: false };
}

export interface VehicleFiles {
  photos?: { id: string; url: string }[];
  documents?: { id: string; url: string }[];
}

/** Retrouve le lien d'un fichier précis parmi les photos et justificatifs d'un véhicule. */
export function pickVehicleFileUrl(detail: VehicleFiles | null | undefined, fileId: string): string | null {
  const found = [...(detail?.photos ?? []), ...(detail?.documents ?? [])].find((f) => f.id === fileId);
  return found && isSafeFileUrl(found.url) ? found.url : null;
}
