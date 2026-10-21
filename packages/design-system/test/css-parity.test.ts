import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { palette, colors, controlSize, radius, spacing, typography, zIndex } from '../src/tokens';
import { motion } from '../src/motion';
import { mapPalette } from '../src/maps';

const css = readFileSync(new URL('../src/theme.css', import.meta.url), 'utf8');

/** Lit les déclarations `--nom: valeur;` du premier bloc :root. */
function vars(source: string): Map<string, string> {
  const start = source.indexOf(':root');
  const root = source.slice(start, source.indexOf('\n}\n', start));
  const map = new Map<string, string>();
  for (const m of root.matchAll(/(--[a-z0-9-]+):\s*([^;]+);/gi)) map.set(m[1], m[2].trim());
  return map;
}
const v = vars(css);
const get = (name: string) => {
  const value = v.get(name);
  if (value === undefined) throw new Error(`Variable CSS absente : ${name}`);
  return value;
};
const rem = (px: number) => `${px / 16}rem`;
const ms = (n: number) => `${n}ms`;

describe('theme.css reste cohérent avec tokens.ts', () => {
  it('couleurs sémantiques', () => {
    const pairs: Array<[string, string]> = [
      ['--color-bg', colors.bg], ['--color-bg-subtle', colors.bgSubtle], ['--color-surface', colors.surface], ['--color-surface-raised', colors.surfaceRaised],
      ['--color-surface-muted', colors.surfaceMuted], ['--color-surface-inverse', colors.surfaceInverse], ['--color-text', colors.text],
      ['--color-text-secondary', colors.textSecondary], ['--color-text-muted', colors.textMuted], ['--color-text-disabled', colors.textDisabled],
      ['--color-text-on-inverse', colors.textOnInverse], ['--color-border', colors.border], ['--color-border-strong', colors.borderStrong],
      ['--color-border-control', colors.borderControl], ['--color-accent', colors.accent], ['--color-accent-hover', colors.accentHover],
      ['--color-accent-pressed', colors.accentPressed], ['--color-accent-soft', colors.accentSoft], ['--color-on-accent', colors.onAccent],
      ['--color-accent-warm', colors.accentWarm], ['--color-focus-ring', colors.focusRing],
    ];
    for (const [name, token] of pairs) expect(get(name).toLowerCase(), name).toBe(token.toLowerCase());
  });

  it('palette cartographique', () => {
    const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    for (const [key, value] of Object.entries(mapPalette)) expect(get(`--color-map-${kebab(key)}`).toLowerCase(), key).toBe(value.toLowerCase());
  });

  it('statuts', () => {
    for (const tone of ['success', 'warning', 'danger', 'info', 'neutral'] as const) {
      expect(get(`--color-${tone}-text`).toLowerCase()).toBe(colors.status[tone].text.toLowerCase());
      expect(get(`--color-${tone}-bg`).toLowerCase()).toBe(colors.status[tone].bg.toLowerCase());
    }
  });

  it('palette de base', () => {
    const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
    for (const [key, value] of Object.entries(palette)) expect(get(`--palette-${kebab(key)}`).toLowerCase(), key).toBe(value.toLowerCase());
  });

  it('espacement, rayons, couches et zones tactiles', () => {
    for (const [k, px] of Object.entries(spacing)) if (k !== '0') expect(get(`--space-${k}`), k).toBe(rem(px));
    expect(get('--radius-none')).toBe('0');
    expect(get('--radius-sm')).toBe(`${radius.sm}px`);
    expect(get('--radius-control')).toBe(`${radius.control}px`);
    expect(get('--radius-md')).toBe(`${radius.md}px`);
    expect(get('--radius-lg')).toBe(`${radius.lg}px`);
    expect(get('--tap-target-min')).toBe(`${controlSize.minTapTarget}px`);
    expect(get('--tap-target-native')).toBe(`${controlSize.nativeTapTarget}px`);
    expect(get('--control-height-md')).toBe(`${controlSize.buttonMd}px`);
    expect(get('--input-height-md')).toBe(`${controlSize.inputMd}px`);
    expect(get('--z-emergency')).toBe(String(zIndex.emergency));
    expect(get('--z-dialog')).toBe(String(zIndex.dialog));
  });

  it('typographie', () => {
    expect(get('--text-body')).toBe(rem(typography.size.body));
    expect(get('--text-caption')).toBe(rem(typography.size.caption));
    expect(get('--text-h3')).toBe(rem(typography.size.h3));
    expect(get('--text-h2')).toBe(rem(typography.size.h2));
    expect(get('--line-height-body')).toBe(String(typography.lineHeight.body));
    expect(get('--font-family-heading')).toContain('Geist');
    expect(get('--font-family-body')).toContain('JetBrains Mono');
  });

  it('mouvement', () => {
    expect(get('--motion-duration-fast')).toBe(ms(motion.duration.fast));
    expect(get('--motion-duration-base')).toBe(ms(motion.duration.base));
    expect(get('--motion-duration-reveal')).toBe(ms(motion.duration.reveal));
    expect(get('--motion-duration-reveal-slow')).toBe(ms(motion.duration.revealSlow));
    expect(get('--motion-duration-reveal-small')).toBe(ms(motion.duration.revealSmall));
    expect(get('--motion-distance-reveal')).toBe(`${motion.distance.reveal}px`);
    expect(get('--motion-stagger')).toBe(ms(motion.stagger));
    expect(get('--motion-ease-standard')).toBe(motion.easing.standard);
  });

  it('respecte prefers-reduced-motion', () => {
    expect(css).toContain('prefers-reduced-motion: reduce');
    expect(readFileSync(new URL('../src/web/reveal.css', import.meta.url), 'utf8')).toContain('prefers-reduced-motion: reduce');
  });
});
