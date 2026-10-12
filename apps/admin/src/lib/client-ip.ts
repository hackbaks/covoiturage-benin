import { isIP } from 'node:net';

/**
 * Adresse IP du visiteur, à transmettre à l'API pour que ses limites de débit (envoi de codes, tentatives)
 * s'appliquent à CE visiteur et non au serveur du back-office, seul « client » vu par l'API.
 *
 * ATTENTION : un reverse proxy classique AJOUTE l'adresse qu'il voit à la fin de `X-Forwarded-For` ; tout ce qui
 * se trouve à sa gauche a été écrit par le visiteur et peut être forgé. L'adresse fiable est donc celle ajoutée par
 * NOTRE proxy : on compte en partant de la DROITE, selon le nombre de proxys de confiance (`TRUSTED_PROXY_HOPS`,
 * 1 par défaut). Ne jamais lire l'entrée de gauche. Le back-office ne doit pas non plus être exposé sans proxy.
 */
export function clientIp(headers: { get(name: string): string | null }, hops = trustedHops()): string | null {
  const parts = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const ip = parts[parts.length - hops];
  return ip && isIP(ip) ? ip : null;
}

/** Nombre de proxys de confiance devant le back-office (valeur invalide ou < 1 : 1). */
export function trustedHops(env: string | undefined = process.env.TRUSTED_PROXY_HOPS): number {
  const n = Number(env);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : 1;
}

export function forwardedHeaders(headers: { get(name: string): string | null }, hops = trustedHops()): Record<string, string> {
  const ip = clientIp(headers, hops);
  return ip ? { 'X-Forwarded-For': ip } : {};
}
