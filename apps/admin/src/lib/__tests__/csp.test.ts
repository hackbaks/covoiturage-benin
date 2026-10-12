import { describe, expect, it } from 'vitest';
import { buildCsp } from '../csp';

const scriptSrc = (csp: string) => csp.match(/script-src[^;]*/)![0];

describe('buildCsp', () => {
  const csp = buildCsp('abc123');

  it("n'autorise que les scripts portant le nonce", () => {
    expect(scriptSrc(csp)).toBe("script-src 'self' 'nonce-abc123' 'strict-dynamic'");
    expect(scriptSrc(csp)).not.toContain('unsafe-inline');
    expect(scriptSrc(csp)).not.toContain('unsafe-eval');
  });

  it("interdit l'intégration dans un cadre, les objets et les formulaires externes", () => {
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).toContain("form-action 'self'");
    expect(csp).toContain("default-src 'self'");
  });

  it("n'ouvre unsafe-eval qu'en développement", () => {
    expect(buildCsp('n', true)).toContain("'unsafe-eval'");
    expect(buildCsp('n', true)).not.toContain('upgrade-insecure-requests');
    expect(csp).toContain('upgrade-insecure-requests');
  });
});
