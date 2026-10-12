/**
 * Content-Security-Policy avec nonce : seuls les scripts émis par ce serveur s'exécutent.
 * En développement, Next a besoin de `unsafe-eval` (rechargement à chaud).
 */
export function buildCsp(nonce: string, dev = false): string {
  const directives = [
    `default-src 'self'`,
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? ` 'unsafe-eval'` : ''}`,
    `style-src 'self' 'unsafe-inline'`,
    `img-src 'self' data: blob:`,
    `font-src 'self'`,
    `connect-src 'self'`,
    `object-src 'none'`,
    `base-uri 'self'`,
    `form-action 'self'`,
    `frame-ancestors 'none'`,
  ];
  if (!dev) directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}
