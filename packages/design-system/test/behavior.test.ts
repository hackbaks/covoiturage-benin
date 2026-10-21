import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { buttonVariantAliases, buttonVariants, rules } from '../src/components';
import { clampDelay, getStaggerDelay, motion } from '../src/motion';
import { fontFamilies, headerShadow, lightTheme, MIN_TOUCH } from '../src/native';
import { statusLabel, statusTone } from '../src/status';
import { colors, controlSize, typography } from '../src/tokens';

describe('mouvement', () => {
  it('la cascade est plafonnée et tolère les valeurs invalides', () => {
    expect(getStaggerDelay(0)).toBe(0);
    expect(getStaggerDelay(2)).toBe(2 * motion.stagger);
    expect(getStaggerDelay(100)).toBe(motion.staggerMax);
    expect(getStaggerDelay(-1)).toBe(0);
    expect(getStaggerDelay(Number.NaN)).toBe(0);
    expect(clampDelay(10_000)).toBe(motion.staggerMax);
    expect(clampDelay(-5)).toBe(0);
    expect(clampDelay(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it('respecte les bornes de la référence', () => {
    expect(motion.duration.reveal).toBeLessThanOrEqual(600);
    expect(motion.distance.reveal).toBeLessThanOrEqual(20);
    expect(motion.staggerMax).toBeLessThanOrEqual(280);
  });
});

describe('états métier', () => {
  it('chaque état a une teinte existante ET un libellé', () => {
    for (const [state, tone] of Object.entries(statusTone)) {
      expect(Object.keys(colors.status), state).toContain(tone);
      expect(statusLabel[state as keyof typeof statusLabel], state).toBeTruthy();
    }
    expect(Object.keys(statusLabel).sort()).toEqual(Object.keys(statusTone).sort());
  });

  it('couvre les états des trois spécifications', () => {
    for (const s of ['verified', 'pending', 'expired', 'cancelled', 'confirmed', 'full', 'reported', 'blocked', 'requested', 'refused', 'completed']) {
      expect(Object.keys(statusTone)).toContain(s);
    }
  });

  it('un état critique n’utilise pas la teinte de marque', () => {
    expect(statusTone.blocked).toBe('danger');
    expect(statusTone.refused).toBe('danger');
  });
});

describe('composants', () => {
  it('les variantes des trois spécifications sont toutes représentées', () => {
    for (const v of ['primary', 'secondary', 'tertiary', 'destructive', 'icon-only', 'outline', 'quiet', 'danger', 'icon']) {
      expect([...buttonVariants, ...Object.keys(buttonVariantAliases)]).toContain(v);
    }
    for (const target of Object.values(buttonVariantAliases)) expect(buttonVariants).toContain(target);
  });

  it('règles transversales', () => {
    expect(rules.fieldLabelVisible).toBe(true);
    expect(rules.statusNeverColorOnly).toBe(true);
    expect(rules.phonePrefix).toBe('+229');
    expect(rules.noScrollRevealOn).toContain('emergency');
  });
});

describe('thème natif', () => {
  it('conserve toutes les clés historiques de l’application mobile', () => {
    for (const key of ['dark', 'bg', 'surface', 'text', 'muted', 'border', 'primary', 'onPrimary', 'danger', 'warn', 'good', 'focus']) {
      expect(lightTheme, key).toHaveProperty(key);
    }
    expect(lightTheme.dark).toBe(false);
  });

  it('s’appuie sur les tokens de référence', () => {
    expect(lightTheme.bg).toBe(colors.bg);
    expect(lightTheme.primary).toBe(colors.accent);
    expect(lightTheme.text).toBe(colors.text);
    expect(MIN_TOUCH).toBeGreaterThanOrEqual(controlSize.minTapTarget);
  });

  it('retombe sur les polices système tant que les fichiers ne sont pas chargés', () => {
    expect(fontFamilies(false).body).toBeUndefined();
    expect(fontFamilies(false).numeric).toBeUndefined();
    expect(fontFamilies(true).body).toBe(typography.native.body);
  });

  it('corps à empattements (Source Serif 4), titres, chiffres et eyebrow en Geist, JetBrains Mono conservée', () => {
    const f = fontFamilies(true);
    for (const family of [f.body, f.bodyMedium, f.bodyBold, f.reading]) expect(family).toMatch(/^SourceSerif4_/);
    for (const family of [f.heading, f.headingBold, f.numeric, f.eyebrow]) expect(family).toMatch(/^Geist_/);
    expect(f.mono).toBe('JetBrainsMono_400Regular');
    expect(typography.fontFamily.body).toContain('serif');
    expect(typography.fontFamily.numeric).toContain('Geist');
    expect(typography.fontFamily.mono).toContain('JetBrains Mono');
  });

  it('expose les nouveaux rôles de couleur et l’ombre d’en-tête', () => {
    expect(lightTheme.danger).toBe(colors.error);
    expect(lightTheme.accentWarmSoft).toBe(colors.accentWarmSoft);
    expect(lightTheme.errorSoft).toBe(colors.errorSoft);
    expect(headerShadow.shadowOpacity).toBeLessThanOrEqual(0.08);
    expect(headerShadow.shadowColor).toBe(colors.text);
  });
});

describe('fichier de tokens du mobile', () => {
  it('est à jour (généré par scripts/sync-mobile.mjs)', () => {
    const run = spawnSync(process.execPath, ['scripts/sync-mobile.mjs', '--check'], { cwd: new URL('..', import.meta.url), encoding: 'utf8' });
    expect(run.stderr + run.stdout).toContain('à jour');
    expect(run.status).toBe(0);
  });
});
