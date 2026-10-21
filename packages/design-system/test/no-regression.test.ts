import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { intentionalChanges, legacy, resolveUnified } from '../src/legacy';
import { colors, breakpoints, radius } from '../src/tokens';
import { motion } from '../src/motion';
import { googleMapsFallbackStyle as ourStyle } from '../src/maps';
import * as interTokens from './fixtures/source-inter.tokens';
import * as interMaps from './fixtures/source-inter.maps';
import * as interMotion from './fixtures/source-inter.motion';
import * as flexokiTokens from './fixtures/source-flexoki.tokens';
import * as canvas from './fixtures/source-canvas.tokens';

/** Vérifie que chaque clé d'une table source est couverte par la correspondance et que le token unifié existe. */
function expectCovered(label: string, sourceKeys: string[], table: Record<string, string>) {
  for (const key of sourceKeys) {
    const path = table[key];
    expect(path, `${label}.${key} n’a pas de correspondance`).toBeTypeOf('string');
    expect(resolveUnified(path), `${label}.${key} → ${path} introuvable dans le design system unifié`).not.toBeUndefined();
  }
}
const keys = (o: object) => Object.keys(o);

describe('aucun token de la spécification « Inter » n’est perdu', () => {
  const t = interTokens;
  it('couleurs', () => expectCovered('inter.colors', keys(t.colors), legacy.inter.colors));
  it('typographie', () => {
    expectCovered('inter.fontFamily', keys(t.typography.fontFamily), legacy.inter.fontFamily);
    expectCovered('inter.fontSize', keys(t.typography.fontSize), legacy.inter.fontSize);
    expectCovered('inter.lineHeight', keys(t.typography.lineHeight), legacy.inter.lineHeight);
    expectCovered('inter.weight', keys(t.typography.weight), legacy.inter.weight);
  });
  it('espacement, rayons, tailles de contrôle, points de rupture, couches', () => {
    expectCovered('inter.spacing', keys(t.spacing), legacy.inter.spacing);
    expectCovered('inter.radius', keys(t.radius), legacy.inter.radius);
    expectCovered('inter.controlSize', keys(t.controlSize), legacy.inter.controlSize);
    expectCovered('inter.breakpoints', keys(t.breakpoints), legacy.inter.breakpoints);
    expectCovered('inter.zIndex', keys(t.zIndex), legacy.inter.zIndex);
  });
  it('mouvement', () => {
    const m = interMotion.motion;
    expectCovered('inter.motion.duration', keys(m.duration), legacy.inter.motionDuration);
    expectCovered('inter.motion.easing', keys(m.easing), legacy.inter.motionEasing);
    expectCovered('inter.motion.reveal', keys(m.reveal), legacy.inter.motionReveal);
    expectCovered('inter.motion.press', keys(m.press), legacy.inter.motionPress);
  });
  it('cartographie', () => expectCovered('inter.mapPalette', keys(interMaps.mapPalette), legacy.inter.mapPalette));
  it('le style Google Maps de repli couvre les mêmes éléments', () => {
    const wanted = interMaps.googleMapsFallbackStyle.map((s) => `${(s as { featureType?: string }).featureType ?? ''}/${s.elementType}`);
    const ours = new Set((ourStyle as ReadonlyArray<{ featureType?: string; elementType: string }>).map((s) => `${s.featureType ?? ''}/${s.elementType}`));
    for (const key of wanted) expect(ours.has(key), key).toBe(true);
  });
});

describe('aucun token de la spécification « Flexoki » (référence) n’est perdu', () => {
  const t = flexokiTokens;
  it('couleurs, palette de base et statuts', () => {
    const { base, status, ...semantic } = t.colors;
    expectCovered('flexoki.colors', keys(semantic), legacy.flexoki.colors);
    expectCovered('flexoki.base', keys(base), legacy.flexoki.base);
    for (const tone of keys(status)) expect(resolveUnified(`colors.status.${tone}`), tone).not.toBeUndefined();
  });
  it('les valeurs de la palette de base sont identiques, au caractère près', () => {
    const { base } = t.colors;
    for (const [k, v] of Object.entries(base)) expect(String(resolveUnified(legacy.flexoki.base[k])).toLowerCase(), k).toBe(String(v).toLowerCase());
  });
  it('chaque couleur sémantique est soit identique à la source, soit déclarée comme changement voulu avec sa valeur d’origine exacte', () => {
    const { status, base, ...semantic } = t.colors;
    const declared = new Map(intentionalChanges.filter(([system]) => system === 'flexoki').map(([, token, was]) => [token, was]));
    const check = (token: string, original: string, current: unknown) => {
      if (String(current).toLowerCase() === original.toLowerCase()) {
        expect(declared.has(token), `${token} est identique à la source : déclaration superflue`).toBe(false);
      } else {
        expect(declared.get(token), `${token} diffère de la source (${original} → ${String(current)}) sans déclaration exacte`).toBe(original);
      }
    };
    for (const [k, v] of Object.entries(semantic)) check(`colors.${k}`, String(v), resolveUnified(legacy.flexoki.colors[k]));
    for (const [tone, v] of Object.entries(status)) {
      const now = resolveUnified(`colors.status.${tone}`) as { text: string; bg: string };
      check(`colors.status.${tone}.text`, v.text, now.text);
      check(`colors.status.${tone}.bg`, v.bg, now.bg);
    }
  });
  it('typographie', () => {
    expectCovered('flexoki.fontFamily', keys(t.typography.fontFamily), legacy.flexoki.fontFamily);
    expectCovered('flexoki.size', keys(t.typography.size), legacy.flexoki.size);
    expectCovered('flexoki.lineHeight', keys(t.typography.lineHeight), legacy.flexoki.lineHeight);
    expectCovered('flexoki.weight', keys(t.typography.weight), legacy.flexoki.weight);
    for (const [k, v] of Object.entries(t.typography.size)) expect(resolveUnified(legacy.flexoki.size[k]), k).toBe(v);
  });
  it('espacement, mise en page, forme', () => {
    expectCovered('flexoki.spacing', keys(t.spacing), legacy.flexoki.spacing);
    expectCovered('flexoki.layout', keys(t.layout), legacy.flexoki.layout);
    expectCovered('flexoki.radius', keys(t.shape.radius), legacy.flexoki.radius);
    expect(resolveUnified(legacy.flexoki.borderWidth)).toBe(t.shape.borderWidth);
    for (const [k, v] of Object.entries(t.shape.radius)) expect(resolveUnified(legacy.flexoki.radius[k]), k).toBe(v);
    for (const [k, v] of Object.entries(t.spacing)) expect(resolveUnified(legacy.flexoki.spacing[k]), k).toBe(v);
  });
  it('mouvement : mêmes valeurs que la référence', () => {
    expectCovered('flexoki.motion.duration', keys(t.motion.duration), legacy.flexoki.motionDuration);
    expectCovered('flexoki.motion.distance', keys(t.motion.distance), legacy.flexoki.motionDistance);
    for (const [k, v] of Object.entries(t.motion.duration)) expect(resolveUnified(legacy.flexoki.motionDuration[k]), k).toBe(v);
    expect(motion.stagger).toBe(t.motion.stagger);
    expect(motion.staggerMax).toBe(t.motion.staggerMax);
    expect(motion.viewport.amount).toBe(t.motion.viewportAmount);
    expect(motion.viewport.margin).toBe(t.motion.viewportMargin);
    expect(motion.easing.standardPoints).toEqual(t.motion.easing.standard);
  });
});

describe('aucun token de la spécification « canvas » n’est perdu', () => {
  it('couleurs, espacement, rayons, mouvement, typographie, ombres, mise en page', () => {
    expectCovered('canvas.colors', keys(canvas.colors), legacy.canvas.colors);
    expectCovered('canvas.spacing', keys(canvas.spacing), legacy.canvas.spacing);
    expectCovered('canvas.radii', keys(canvas.radii), legacy.canvas.radii);
    expectCovered('canvas.motion', keys(canvas.motion), legacy.canvas.motion);
    expectCovered('canvas.typography', keys(canvas.typography), legacy.canvas.typography);
    expectCovered('canvas.shadows', keys(canvas.shadows), legacy.canvas.shadows);
    expectCovered('canvas.layout', keys(canvas.layout), legacy.canvas.layout);
    expectCovered('canvas.borderWidth', keys(canvas.borderWidth), legacy.canvas.borderWidth);
  });
  it('les valeurs sans conflit sont reprises à l’identique', () => {
    for (const [k, v] of Object.entries(canvas.spacing)) expect(resolveUnified(legacy.canvas.spacing[k]), k).toBe(v);
    for (const [k, v] of Object.entries(canvas.layout)) expect(resolveUnified(legacy.canvas.layout[k]), k).toBe(v);
    for (const [k, v] of Object.entries(canvas.borderWidth)) expect(resolveUnified(legacy.canvas.borderWidth[k]), k).toBe(v);
  });
});

/**
 * Toute différence de VALEUR entre une source et le design system unifié doit être déclarée dans `intentionalChanges`
 * (et inversement : aucune déclaration périmée). Une différence silencieuse fait échouer le test.
 */
describe('toute différence de valeur est déclarée', () => {
  const same = (a: unknown, b: unknown) => {
    if (typeof a === 'string' && typeof b === 'string') return a.toLowerCase() === b.toLowerCase();
    return JSON.stringify(a) === JSON.stringify(b);
  };
  const diffs = (system: string, group: string, source: Record<string, unknown>, table: Record<string, string>) =>
    Object.entries(source)
      .filter(([k, v]) => typeof v !== 'object' && !same(v, resolveUnified(table[k])))
      .map(([k]) => `${system}:${group}.${k}`);
  const t = interTokens;
  const m = interMotion.motion;
  const { status: _status, base: _base, ...flexokiColors } = flexokiTokens.colors;

  const actual = [
    ...diffs('inter', 'colors', t.colors, legacy.inter.colors),
    ...diffs('inter', 'fontFamily', t.typography.fontFamily, legacy.inter.fontFamily),
    ...diffs('inter', 'fontSize', t.typography.fontSize, legacy.inter.fontSize),
    ...diffs('inter', 'lineHeight', t.typography.lineHeight, legacy.inter.lineHeight),
    ...diffs('inter', 'weight', t.typography.weight, legacy.inter.weight),
    ...diffs('inter', 'spacing', t.spacing, legacy.inter.spacing),
    ...diffs('inter', 'radius', t.radius, legacy.inter.radius),
    ...diffs('inter', 'controlSize', t.controlSize, legacy.inter.controlSize),
    ...diffs('inter', 'breakpoints', t.breakpoints, legacy.inter.breakpoints),
    ...diffs('inter', 'zIndex', t.zIndex, legacy.inter.zIndex),
    ...diffs('inter', 'motionDuration', m.duration, legacy.inter.motionDuration),
    ...diffs('inter', 'motionEasing', m.easing, legacy.inter.motionEasing),
    ...diffs('inter', 'motionReveal', m.reveal, legacy.inter.motionReveal),
    ...diffs('inter', 'motionPress', m.press, legacy.inter.motionPress),
    ...diffs('inter', 'mapPalette', interMaps.mapPalette, legacy.inter.mapPalette),
    ...diffs('canvas', 'colors', canvas.colors, legacy.canvas.colors),
    ...diffs('canvas', 'radii', canvas.radii, legacy.canvas.radii),
    ...diffs('canvas', 'motion', canvas.motion, legacy.canvas.motion),
    ...diffs('canvas', 'typography', canvas.typography, legacy.canvas.typography),
    ...diffs('canvas', 'shadows', canvas.shadows, legacy.canvas.shadows),
    ...diffs('flexoki', 'fontFamily', flexokiTokens.typography.fontFamily, legacy.flexoki.fontFamily),
    ...diffs('flexoki', 'colors', flexokiColors, legacy.flexoki.colors),
    ...Object.entries(flexokiTokens.colors.status).flatMap(([tone, v]) =>
      (['text', 'bg'] as const)
        .filter((f) => !same(v[f], (resolveUnified(`colors.status.${tone}`) as Record<string, string>)[f]))
        .map((f) => `flexoki:colors.status.${tone}.${f}`),
    ),
  ];
  const declared = intentionalChanges.map(([system, token]) => `${system}:${token}`);
  const covers = (decl: string, diff: string) => (decl.endsWith('.*') ? diff.startsWith(decl.slice(0, -1)) : decl === diff);

  it('aucune différence silencieuse', () => {
    expect(actual.filter((d) => !declared.some((decl) => covers(decl, d)))).toEqual([]);
  });
  it('aucune déclaration périmée', () => {
    expect(declared.filter((decl) => !actual.some((d) => covers(decl, d)))).toEqual([]);
  });
  it('chaque déclaration précise indique la valeur d’origine exacte de la source', () => {
    const originals: Record<string, unknown> = {
      'inter:lineHeight.tight': t.typography.lineHeight.tight,
      'inter:lineHeight.heading': t.typography.lineHeight.heading,
      'inter:lineHeight.body': t.typography.lineHeight.body,
      'inter:radius.md': t.radius.md,
      'inter:radius.lg': t.radius.lg,
      'inter:breakpoints.xxl': t.breakpoints.xxl,
      'inter:radius.xl': t.radius.xl,
      'inter:motionDuration.reveal': m.duration.reveal,
      'inter:motionEasing.standard': m.easing.standard,
      'inter:motionReveal.threshold': m.reveal.threshold,
      'inter:motionReveal.staggerStep': m.reveal.staggerStep,
      ...Object.fromEntries(Object.entries(flexokiColors).map(([k, v]) => [`flexoki:colors.${k}`, v])),
      ...Object.fromEntries(
        Object.entries(flexokiTokens.colors.status).flatMap(([tone, v]) => [
          [`flexoki:colors.status.${tone}.text`, v.text],
          [`flexoki:colors.status.${tone}.bg`, v.bg],
        ]),
      ),
      'canvas:radii.md': canvas.radii.md,
      'canvas:radii.lg': canvas.radii.lg,
      'canvas:motion.revealDurationMs': canvas.motion.revealDurationMs,
      'canvas:motion.staggerMs': canvas.motion.staggerMs,
    };
    for (const [system, token, was] of intentionalChanges) {
      const key = `${system}:${token}`;
      if (key in originals) expect(String(originals[key]), key).toBe(was);
    }
    // Toute valeur d'origine répertoriée qui diffère encore du design system doit être déclarée ; les autres (identiques) ne le sont pas.
    const stillDiffers = (key: string) => actual.includes(key);
    expect(Object.keys(originals).filter((k) => stillDiffers(k) && !declared.includes(k))).toEqual([]);
  });
});

describe('la palette des maquettes Figma de l’étape 8 l’emporte', () => {
  it('sur les valeurs relevées dans les maquettes, exactement', () => {
    expect(colors.bg).toBe('#FDF8F7');
    expect(colors.bgSubtle).toBe('#F7F2F2');
    expect(colors.surface).toBe('#F2EDEC');
    expect(colors.surfaceMuted).toBe('#ECE7E6');
    expect(colors.surfaceRaised).toBe('#FFFFFF');
    expect(colors.text).toBe('#1C1B1B');
    expect(colors.textSecondary).toBe('#424751');
    expect(colors.textMuted).toBe('#424751');
    expect(colors.accent).toBe('#004686');
    expect(colors.onAccent).toBe('#FFFFFF');
    expect(colors.accentWarm).toBe('#A14000');
    expect(colors.accentWarmSoft).toBe('#FFDBCC');
    expect(colors.onAccentWarmSoft).toBe('#351000');
    expect(colors.accentWarmVivid).toBe('#FF8445');
    expect(colors.error).toBe('#BA1A1A');
    expect(colors.errorSoft).toBe('#FFDAD6');
    expect(colors.onErrorSoft).toBe('#93000A');
  });
  it('sur la géométrie et les points de rupture', () => {
    expect(radius.lg).toBeLessThanOrEqual(8);
    expect(breakpoints.xxl).toBe(1440);
  });
  it('les couleurs de l’ancienne référence ne sont plus utilisées, mais restent dans la palette de base', () => {
    expect(colors.accent).not.toBe(flexokiTokens.colors.accent);
    expect(colors.base.blue).toBe(flexokiTokens.colors.base.blue);
    expect(colors.base.paper).toBe(flexokiTokens.colors.base.paper);
  });
});
