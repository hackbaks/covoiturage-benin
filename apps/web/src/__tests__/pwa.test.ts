import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { colors } from '@covoiturage/design-system/tokens';
import manifest from '@/app/manifest';

const publicDir = path.resolve(__dirname, '../../public');

describe('Manifeste PWA', () => {
  const m = manifest();

  it("est installable : nom, démarrage, affichage autonome", () => {
    expect(m.name).toBe('Covoiturage Bénin');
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
