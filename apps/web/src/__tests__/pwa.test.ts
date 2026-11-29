import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { colors } from '@covoiturage/design-system/tokens';
import manifest from '@/app/manifest';
import OfflinePage from '@/app/hors-ligne/page';

const publicDir = path.resolve(__dirname, '../../public');

describe('Manifeste PWA', () => {
  const m = manifest();

  it("est installable : nom, démarrage, affichage autonome", () => {
    expect(m.name).toBe('YENAWA');
    expect(m.display).toBe('standalone');
    expect(m.start_url).toBe('/app');
    expect(m.lang).toBe('fr');
  });

  it('reprend les couleurs du design system (aucune valeur en dur)', () => {
    expect(m.theme_color).toBe(colors.accent);
    expect(m.background_color).toBe(colors.bg);
  });

  it('déclare 192 et 512 px et une icône maskable, toutes présentes sur le disque', () => {
    const sizes = m.icons?.map((i) => i.sizes);
    expect(sizes).toContain('192x192');
    expect(sizes).toContain('512x512');
    expect(m.icons?.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const icon of m.icons ?? []) expect(existsSync(path.join(publicDir, icon.src))).toBe(true);
  });
});

describe('Service worker', () => {
  const source = readFileSync(path.join(publicDir, 'sw.js'), 'utf8');

  it('est du JavaScript valide', () => {
    expect(() => new vm.Script(source)).not.toThrow();
  });

  it('met la page hors ligne en cache et sert de repli aux navigations', () => {
    expect(source).toContain("OFFLINE_URL = '/hors-ligne'");
    expect(source).toContain("request.mode === 'navigate'");
  });

  it("ne met jamais en cache l'API ni les requêtes autres que GET", () => {
    expect(source).toContain("request.method !== 'GET'");
    expect(source).toContain('url.origin !== self.location.origin');
  });

  it('la page hors ligne est rendue sans dépendre du réseau', () => {
    expect(renderToStaticMarkup(OfflinePage())).toContain('Tu n’es pas connecté');
  });

  it('la page hors ligne n’embarque ni l’en-tête ni le pied de page du site public', () => {
    const html = renderToStaticMarkup(OfflinePage());
    expect(html).not.toContain('site-header');
    expect(html).not.toContain('site-footer');
  });
});
