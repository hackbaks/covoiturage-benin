import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Me } from '@/lib/api-types';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { HomeView } from '@/components/home/HomeView';

const me: Me = { id: 'u1', phone: '+2290197000000', firstName: 'Awa', lastName: 'Dossou', district: null, photoKey: null, consentAt: '2026-11-01T00:00:00Z', createdAt: '2026-11-01T00:00:00Z' };
const render = (user?: Me) => {
  const qc = new QueryClient();
  if (user) qc.setQueryData(['me'], user);
  return renderToStaticMarkup(
    <QueryClientProvider client={qc}>
      <HomeView />
    </QueryClientProvider>,
  );
};

describe('Accueil', () => {
  it('salue l’utilisateur et mène à la recherche (textes du mobile)', () => {
    const html = render(me);
    expect(html).toContain('Bonjour Awa Dossou');
    expect(html).toContain('Tu vas quelque part ? Ne fais pas forcément le trajet seul.');
    expect(html).toContain('Je cherche une place');
    expect(html).toContain('href="/app/recherche"');
  });

  it('reste lisible avant le chargement du profil', () => {
    expect(render()).toContain('Bonjour');
  });

  it('ne contient que des liens vers des pages qui existent', async () => {
    const { existsSync } = await import('node:fs');
    const path = await import('node:path');
    const hrefs = [...render(me).matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1]);
    for (const href of hrefs) {
      const rel = href.replace('/app', '').replace(/^\//, '');
      expect(existsSync(path.resolve(__dirname, '../app/app/(connecte)', rel, 'page.tsx')), href).toBe(true);
    }
  });
});
