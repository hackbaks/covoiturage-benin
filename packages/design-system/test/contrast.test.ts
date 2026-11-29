import { describe, expect, it } from 'vitest';
import { contrastRatio, WCAG } from '../src/contrast';
import { colors } from '../src/tokens';
import { mapPalette } from '../src/maps';

const ratio = (fg: string, bg: string) => contrastRatio(fg, bg);

describe('contraste WCAG AA', () => {
  const surfaces = { bg: colors.bg, bgSubtle: colors.bgSubtle, surface: colors.surface, surfaceRaised: colors.surfaceRaised, surfaceMuted: colors.surfaceMuted };

  it('le texte courant atteint 4,5:1 sur toutes les surfaces', () => {
    for (const [name, bg] of Object.entries(surfaces)) {
      for (const fg of [colors.text, colors.textSecondary, colors.textMuted]) expect(ratio(fg, bg), `${fg} sur ${name}`).toBeGreaterThanOrEqual(WCAG.text);
    }
  });

  it('valeurs annoncées par la charte YENAWA', () => {
    expect(ratio(colors.text, colors.bg)).toBeCloseTo(17.23, 1);
    expect(ratio(colors.accent, colors.bg)).toBeCloseTo(7.79, 1);
  });

  it('accent, liens et boutons primaires', () => {
    expect(ratio(colors.accent, colors.bg)).toBeGreaterThanOrEqual(WCAG.text);
    expect(ratio(colors.accent, colors.surfaceRaised)).toBeGreaterThanOrEqual(WCAG.text);
    for (const bg of [colors.accent, colors.accentHover, colors.accentPressed]) expect(ratio(colors.onAccent, bg)).toBeGreaterThanOrEqual(WCAG.text);
    expect(ratio(colors.accent, colors.accentSoft)).toBeGreaterThanOrEqual(WCAG.text);
  });

  it('chaque statut est lisible sur son fond et sur le fond de page', () => {
    for (const [tone, s] of Object.entries(colors.status)) {
      expect(ratio(s.text, s.bg), `${tone} sur son fond`).toBeGreaterThanOrEqual(WCAG.text);
      expect(ratio(s.text, colors.bg), `${tone} sur la page`).toBeGreaterThanOrEqual(WCAG.text);
    }
  });

  it('accent chaud et texte sur fond inversé', () => {
    expect(ratio(colors.accentWarm, colors.bg)).toBeGreaterThanOrEqual(WCAG.text);
    expect(ratio(colors.textOnInverse, colors.surfaceInverse)).toBeGreaterThanOrEqual(WCAG.text);
  });

  it('les contrôles de saisie ont une bordure d’au moins 3:1 (WCAG 1.4.11)', () => {
    for (const bg of [colors.bg, colors.surfaceRaised]) expect(ratio(colors.borderControl, bg)).toBeGreaterThanOrEqual(WCAG.ui);
  });

  it('l’anneau de focus est visible sur toutes les surfaces', () => {
    for (const bg of Object.values(surfaces)) expect(ratio(colors.focusRing, bg)).toBeGreaterThanOrEqual(WCAG.ui);
  });

  it('documente l’écart connu de la référence : #A8A59B ne suffit pas pour une bordure de contrôle', () => {
    expect(ratio(colors.borderStrong, colors.bg)).toBeLessThan(WCAG.ui);
  });

  it('la route et les marqueurs ressortent sur la carte', () => {
    expect(ratio(mapPalette.route, mapPalette.land)).toBeGreaterThanOrEqual(WCAG.ui);
    expect(ratio(mapPalette.destination, mapPalette.land)).toBeGreaterThanOrEqual(WCAG.ui);
    expect(ratio(mapPalette.meetingPoint, mapPalette.land)).toBeGreaterThanOrEqual(WCAG.ui);
    expect(ratio(mapPalette.label, mapPalette.land)).toBeGreaterThanOrEqual(WCAG.text);
  });

  it('accent chaud : lisible en petit texte sur le fond et le blanc, réservé au grand texte ou au décor sur les surfaces atténuées', () => {
    for (const bg of [colors.bg, colors.surfaceRaised]) expect(ratio(colors.accentWarm, bg)).toBeGreaterThanOrEqual(WCAG.text);
    for (const bg of [colors.bgSubtle, colors.surfaceMuted]) expect(ratio(colors.accentWarm, bg)).toBeGreaterThanOrEqual(WCAG.large);
  });

  it('la bordure de champ reste d’au moins 3:1 sur les surfaces où un champ peut se trouver', () => {
    for (const bg of [colors.bg, colors.surfaceRaised, colors.bgSubtle]) expect(ratio(colors.borderControl, bg), bg).toBeGreaterThanOrEqual(WCAG.ui);
  });
});
