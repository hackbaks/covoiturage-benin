/**
 * Content-Security-Policy du site et de la PWA, avec jeton (nonce) : seuls les scripts émis par ce serveur s'exécutent, un script
 * injecté (XSS) ne s'exécute pas. En développement, Next a besoin de `unsafe-eval` (rechargement à chaud).
 *
 * Le navigateur parle à deux origines seulement : ce serveur et le stockage de fichiers (envoi direct des pièces par adresse signée,
 * affichage des photos de véhicule). L'origine du stockage vient de STORAGE_ORIGIN ; sans elle, ces envois sont bloqués.
 */
export function storageOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

export function buildCsp(nonce: string, opts: { dev?: boolean; storage?: string | null } = {}): string {
  const storage = opts.storage ? ` ${opts.storage}` : '';
  const directives = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${opts.dev ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:${storage}`,
    `font-src 'self'`,
    `connect-src 'self'${storage}`,
    `manifest-src 'self'`,
    `worker-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ];
  if (!opts.dev) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}
