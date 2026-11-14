import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn(), push: vi.fn() }), usePathname: () => '/app/profil' }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import ProfilePage from '@/app/app/(connecte)/profil/page';
import { signOut } from '@/lib/session-actions';

describe('Déconnexion', () => {
  it('révoque la session, vide le cache et renvoie vers la connexion', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['me'], { id: 'u1' });
    const go = vi.fn();
    const call = vi.fn().mockResolvedValue(undefined);
    await signOut(qc, go, call);
    expect(call).toHaveBeenCalledWith('/deconnexion');
    expect(qc.getQueryData(['me'])).toBeUndefined();
    expect(go).toHaveBeenCalledWith('/app/connexion');
  });

  it('déconnecte localement même si la révocation échoue', async () => {
    const qc = new QueryClient();
    qc.setQueryData(['me'], { id: 'u1' });
    const go = vi.fn();
    await signOut(qc, go, vi.fn().mockRejectedValue(new Error('réseau')));
    expect(qc.getQueryData(['me'])).toBeUndefined();
    expect(go).toHaveBeenCalledWith('/app/connexion');
  });
});

describe('Page profil', () => {
  it('s’affiche en attente des données (chargement annoncé), sans erreur', () => {
    const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><ProfilePage /></QueryClientProvider>);
    expect(html).toContain('Chargement');
  });
});
