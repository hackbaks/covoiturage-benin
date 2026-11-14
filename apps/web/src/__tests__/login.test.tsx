import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

const jar = vi.hoisted(() => ({ values: {} as Record<string, string> }));
const redirect = vi.hoisted(() => vi.fn((to: string) => {
  throw new Error(`REDIRECT:${to}`);
}));
vi.mock('next/headers', () => ({ cookies: async () => ({ get: (n: string) => (jar.values[n] ? { value: jar.values[n] } : undefined) }) }));
vi.mock('next/navigation', () => ({ redirect, useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn(), refresh: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import LoginLayout from '@/app/app/connexion/layout';
import { CodeForm } from '@/components/auth/CodeForm';
import { LoginForm } from '@/components/auth/LoginForm';
import { clearPhone, onlyCodeDigits, PHONE_KEY, readPhone, RESEND_SECONDS, safeReturn, savePhone } from '@/lib/login';

describe('Redirection après connexion', () => {
  it('accepte les pages de l’espace connecté', () => {
    for (const ok of ['/app', '/app/reservations', '/app/reservations/abc?x=1', '/app?a=1']) expect(safeReturn(ok)).toBe(ok);
  });

  it('refuse tout ce qui sort du site ou boucle sur la connexion', () => {
    for (const bad of ['https://pirate.example', '//pirate.example', '/autre', '/app//pirate.example', '/app\\pirate', '/appli', '/app/connexion', '/app/connexion/code', '', null, undefined]) {
      expect(safeReturn(bad), String(bad)).toBe('/app');
    }
  });
});

describe('Saisie du code et numéro en cours', () => {
  it('ne garde que 6 chiffres, même collés avec des espaces', () => {
    expect(onlyCodeDigits('123 456')).toBe('123456');
    expect(onlyCodeDigits('12ab34-56789')).toBe('123456');
    expect(onlyCodeDigits('')).toBe('');
  });

  it('mémorise le numéro dans l’onglet et tolère un stockage indisponible', () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    savePhone(storage, '+2290197000000');
    expect(data.get(PHONE_KEY)).toBe('+2290197000000');
    expect(readPhone(storage)).toBe('+2290197000000');
    clearPhone(storage);
    expect(readPhone(storage)).toBeNull();

    const broken = { getItem: () => { throw new Error('refusé'); }, setItem: () => { throw new Error('refusé'); }, removeItem: () => { throw new Error('refusé'); } };
    expect(() => savePhone(broken, 'x')).not.toThrow();
    expect(() => clearPhone(broken)).not.toThrow();
    expect(readPhone(broken)).toBeNull();
    expect(readPhone(undefined)).toBeNull();
    expect(RESEND_SECONDS).toBe(45);
  });
});

describe('Écrans de connexion', () => {
  it('l’écran du numéro reprend les textes du mobile', () => {
    const html = renderToStaticMarkup(<LoginForm />);
    for (const s of ['Tu vas quelque part ?', 'Numéro de téléphone', 'Recevoir mon code', 'Pas de mot de passe à retenir']) expect(html).toContain(s);
    expect(html).toContain('type="tel"');
    expect(html).toMatch(/autocomplete="tel"/i);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Recevoir mon code/);
  });

  it('l’écran du code attend le numéro mémorisé avant de s’afficher', () => {
    expect(renderToStaticMarkup(<CodeForm />)).toContain('Chargement…');
  });

  it('un utilisateur déjà connecté est renvoyé à l’accueil, sinon l’écran s’affiche sans navigation', async () => {
    jar.values = { cb_app_access: 'x' };
    await expect(LoginLayout({ children: <p>x</p> })).rejects.toThrow('REDIRECT:/app');
    jar.values = {};
    const html = renderToStaticMarkup(await LoginLayout({ children: <p>formulaire</p> }));
    expect(html).toContain('formulaire');
    expect(html).not.toContain('app-nav');
  });
});
