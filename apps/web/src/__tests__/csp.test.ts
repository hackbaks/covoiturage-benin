import { describe, expect, it } from 'vitest';
import { buildCsp, storageOrigin } from '@/lib/csp';

const part = (csp: string, name: string) => csp.match(new RegExp(`${name}[^;]*`))![0];

describe('buildCsp (site et PWA)', () => {
  const csp = buildCsp('abc123', { storage: 'https://stockage.exemple' });

  it("n'autorise que les scripts portant le nonce, ni inline ni eval", () => {
    expect(part(csp, 'script-src')).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
  });
  it('interdit cadres, objets, base externe et formulaires vers l’extérieur', () => {
    for (const d of ["frame-ancestors 'none'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "default-src 'self'"]) expect(csp).toContain(d);
  });
  it('autorise le stockage de fichiers seulement pour les connexions et les images, et rien d’autre', () => {
    expect(part(csp, 'connect-src')).toBe("connect-src 'self' https://stockage.exemple");
    expect(part(csp, 'img-src')).toBe("img-src 'self' data: blob: https://stockage.exemple");
    expect(part(csp, 'script-src')).not.toContain('stockage');
    expect(part(csp, 'default-src')).not.toContain('stockage');
  });
  it('sans origine de stockage, rien d’externe n’est autorisé', () => {
    const none = buildCsp('n');
    expect(part(none, 'connect-src')).toBe("connect-src 'self'");
    expect(none).not.toMatch(/https?:\/\//);
  });
  it("n'ouvre unsafe-eval qu'en développement ; force HTTPS ailleurs", () => {
    expect(buildCsp('n', { dev: true })).toContain("'unsafe-eval'");
    expect(buildCsp('n', { dev: true })).not.toContain('upgrade-insecure-requests');
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain('upgrade-insecure-requests');
  });
  it('storageOrigin ne garde que l’origine d’une adresse http(s) valide', () => {
    expect(storageOrigin('https://s3.exemple.bj/bucket/x?y=1')).toBe('https://s3.exemple.bj');
    expect(storageOrigin('javascript:alert(1)')).toBeNull();
    expect(storageOrigin('pas une url')).toBeNull();
    expect(storageOrigin(undefined)).toBeNull();
  });
});
