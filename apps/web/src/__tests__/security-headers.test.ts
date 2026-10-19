import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import ContactPage from '@/app/contact/page';

type Header = { key: string; value: string };

/** Recharge la configuration Next pour l'environnement demandé (la CSP en dépend). */
async function headersOf(env: 'production' | 'development' = 'production'): Promise<Header[]> {
  vi.stubEnv('NODE_ENV', env);
  vi.resetModules();
  // @ts-expect-error module .mjs sans déclaration de types
  const { default: nextConfig } = await import('../../next.config.mjs');
  const rules = await nextConfig.headers();
  return rules[0].headers as Header[];
}

afterEach(() => vi.unstubAllEnvs());

describe('en-têtes de sécurité du site public', () => {
  it('pose une CSP sans ressource tierce, sans encadrement possible et sans objet embarqué', async () => {
    const csp = (await headersOf()).find((h) => h.key === 'Content-Security-Policy')?.value ?? '';
    for (const directive of ["default-src 'self'", "img-src 'self' data:", "frame-ancestors 'none'", "base-uri 'self'", "form-action 'self'", "object-src 'none'"]) {
      expect(csp).toContain(directive);
    }
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).not.toMatch(/https?:|\*/);
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("n'autorise l'évaluation dynamique qu'en développement", async () => {
    const csp = (await headersOf('development')).find((h) => h.key === 'Content-Security-Policy')?.value ?? '';
    expect(csp).toContain("'unsafe-eval'");
  });

  it('conserve les autres en-têtes de sécurité', async () => {
    const keys = (await headersOf()).map((h) => h.key);
    expect(keys).toEqual(expect.arrayContaining(['X-Content-Type-Options', 'X-Frame-Options', 'Referrer-Policy', 'Permissions-Policy']));
  });
});

describe('formulaire de contact', () => {
  it('est en POST dès maintenant et son envoi reste désactivé', () => {
    const html = renderToStaticMarkup(ContactPage());
    expect(html).toMatch(/<form[^>]*method="post"/);
    expect(html).toMatch(/<button[^>]*type="submit"[^>]*disabled/);
  });
});
