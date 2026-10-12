import { isIP } from 'node:net';

/**
 * Adresse IP du visiteur, à transmettre à l'API pour que ses limites de débit (envoi de codes, tentatives)
 * s'appliquent à CE visiteur et non au serveur du back-office, qui est le seul « client » vu par l'API.
 *
 * L'en-tête `X-Forwarded-For` n'est fiable que s'il est posé par NOTRE reverse proxy. Le back-office ne doit
 * donc jamais être exposé directement à Internet : sinon un attaquant forgerait cet en-tête pour contourner les limites.
 * On ne garde que la première adresse valide : une valeur malformée ne peut pas injecter autre chose dans l'en-tête.
 */
export function clientIp(headers: { get(name: string): string | null }): string | null {
  const candidates = [headers.get('x-forwarded-for')?.split(',')[0], headers.get('x-real-ip')];
  for (const c of candidates) {
    const ip = c?.trim();
    if (ip && isIP(ip)) return ip;
  }
  return null;
}

export function forwardedHeaders(headers: { get(name: string): string | null }): Record<string, string> {
  const ip = clientIp(headers);
  return ip ? { 'X-Forwarded-For': ip } : {};
}
