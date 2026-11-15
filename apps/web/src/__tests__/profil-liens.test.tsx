import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/app/profil' }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { ProfileView } from '@/components/profile/ProfileView';

const html = () => {
  const qc = new QueryClient();
  qc.setQueryData(['me'], { id: 'u1', phone: '+22901020304', firstName: 'Awa', lastName: 'K', identityStatus: 'NONE' });
  return renderToStaticMarkup(<QueryClientProvider client={qc}><ProfileView /></QueryClientProvider>);
};

describe('Liens du profil', () => {
  it('chaque lien mène à une page qui existe', () => {
    const hrefs = [...html().matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThan(3);
    for (const href of hrefs) expect(pageExists(href), href).toBe(true);
  });

  it('donne accès aux transactions et à la vérification d’identité', () => {
    expect(html()).toContain('href="/app/transactions"');
    expect(html()).toContain('href="/app/identite"');
    expect(html()).toContain('href="/app/notifications"');
    expect(html()).toContain('href="/app/evaluations/u1"');
    expect(html()).toContain('href="/app/incidents"');
    expect(html()).toContain('href="/app/bloques"');
    expect(html()).toContain('href="/app/urgence"');
    expect(html()).toContain('Vérifier mon identité');
  });
});
