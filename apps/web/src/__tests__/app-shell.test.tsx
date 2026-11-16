import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { APP_TABS, activeTab } from '@/lib/app-nav';

const jar = vi.hoisted(() => ({ values: {} as Record<string, string> }));
const redirect = vi.hoisted(() => vi.fn((to: string) => {
  throw new Error(`REDIRECT:${to}`);
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (n: string) => (jar.values[n] ? { value: jar.values[n] } : undefined) }) }));
vi.mock('next/navigation', () => ({ redirect, usePathname: () => '/app/reservations/abc', useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import ConnectedLayout from '@/app/app/(connecte)/layout';
import { AppNav } from '@/components/AppNav';

describe('Navigation de l’espace connecté', () => {
  it('propose les quatre onglets du mobile', () => {
    expect(APP_TABS.map((t) => t.label)).toEqual(['Accueil', 'Réservations', 'Conduire', 'Profil']);
  });

  it('active l’onglet correspondant, le plus spécifique l’emportant', () => {
    expect(activeTab('/app')?.label).toBe('Accueil');
    expect(activeTab('/app/recherche')?.label).toBe('Accueil');
    expect(activeTab('/app/reservations/xyz')?.label).toBe('Réservations');
    expect(activeTab('/app/paiement/xyz')?.label).toBe('Réservations');
    expect(activeTab('/app/conduire/vehicules')?.label).toBe('Conduire');
    expect(activeTab('/app/profil')?.label).toBe('Profil');
    expect(activeTab('/ailleurs')).toBeNull();
  });

  it('marque l’onglet courant avec aria-current et masque les icônes aux lecteurs d’écran', () => {
    const html = renderToStaticMarkup(<AppNav />);
    expect(html.match(/aria-current="page"/g)).toHaveLength(1);
    expect(html).toMatch(/aria-current="page"[^>]*>.*?Réservations/s);
    expect(html).toContain('aria-label="Navigation principale"');
    expect(html.match(/<svg[^>]*aria-hidden="true"/g)).toHaveLength(4); // une icône Lucide par onglet
    expect(html).not.toMatch(/[\u{1F300}-\u{1FAFF}]/u); // aucun emoji
  });
});

describe('Accès à l’espace connecté', () => {
  beforeEach(() => {
    jar.values = {};
    redirect.mockClear();
  });

  it('renvoie vers la connexion sans cookie de session', async () => {
    await expect(ConnectedLayout({ children: <p>secret</p> })).rejects.toThrow('REDIRECT:/app/connexion');
  });

  it('laisse passer avec un jeton d’accès ou de rafraîchissement', async () => {
    for (const name of ['cb_app_access', 'cb_app_refresh']) {
      jar.values = { [name]: 'x' };
      const html = renderToStaticMarkup(await ConnectedLayout({ children: <p>contenu</p> }));
      // La coque s'affiche ; la page demandée attend la garde de première prise de contact (chargement du profil).
      expect(html).toContain('id="contenu"');
      expect(html).toContain('role="status"');
      expect(html).not.toContain('<p>contenu</p>');
    }
    expect(redirect).not.toHaveBeenCalled();
  });
});
