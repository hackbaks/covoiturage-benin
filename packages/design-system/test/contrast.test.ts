import { describe, expect, it } from 'vitest';
import { contrastRatio, WCAG } from '../src/contrast';
import { colors, typography } from '../src/tokens';
import { mapPalette } from '../src/maps';

const ratio = (fg: string, bg: string) => contrastRatio(fg, bg);

describe('contraste WCAG AA', () => {
  const surfaces = { bg: colors.bg, bgSubtle: colors.bgSubtle, surface: colors.surface, surfaceRaised: colors.surfaceRaised, surfaceMuted: colors.surfaceMuted };

  it('le texte courant atteint 4,5:1 sur toutes les surfaces', () => {
    for (const [name, bg] of Object.entries(surfaces)) {
      for (const fg of [colors.text, colors.textSecondary, colors.textMuted]) expect(ratio(fg, bg), `${fg} sur ${name}`).toBeGreaterThanOrEqual(WCAG.text);
    }
  });

  it('valeurs annoncées dans la spécification', () => {
    expect(ratio(colors.text, colors.bg)).toBeCloseTo(16.32, 1);
    expect(ratio(colors.textMuted, colors.bg)).toBeCloseTo(8.86, 1);
    expect(ratio(colors.accent, colors.bg)).toBeCloseTo(8.98, 1);
  });

  it('accent, liens et boutons primaires', () => {
    expect(ratio(colors.accent, colors.bg)).toBeGreaterThanOrEqual(WCAG.text);
    expect(ratio(colors.accent, colors.surfaceRaised)).toBeGreaterThanOrEqual(WCAG.text);
    for (const bg of [colors.accent, colors.accentHover, colors.accentPressed]) expect(ratio(colors.onAccent, bg)).toBeGreaterThanOrEqual(WCAG.text);
    expect(ratio(colors.accent, colors.accentSoft)).toBeGreaterThanOrEqual(WCAG.text);
  });

  it('chaque statut est lisible sur son fond et sur toutes les surfaces', () => {
    for (const [tone, s] of Object.entries(colors.status)) {
      expect(ratio(s.text, s.bg), `${tone} sur son fond`).toBeGreaterThanOrEqual(WCAG.text);
      for (const [name, bg] of Object.entries(surfaces)) expect(ratio(s.text, bg), `${tone} sur ${name}`).toBeGreaterThanOrEqual(WCAG.text);
    }
  });

  it('le point de couleur d’un statut (source) se distingue du fond de page', () => {
    for (const [tone, s] of Object.entries(colors.status)) expect(ratio(s.source, colors.bg), tone).toBeGreaterThanOrEqual(WCAG.ui);
  });

  it('texte sur fond inversé', () => {
    expect(ratio(colors.textOnInverse, colors.surfaceInverse)).toBeGreaterThanOrEqual(WCAG.text);
  });

  it('les contrôles de saisie ont une bordure d’au moins 3:1 (WCAG 1.4.11)', () => {
    for (const bg of [colors.bg, colors.surfaceRaised]) expect(ratio(colors.borderControl, bg)).toBeGreaterThanOrEqual(WCAG.ui);
  });

  it('l’anneau de focus est visible sur toutes les surfaces', () => {
    for (const bg of Object.values(surfaces)) expect(ratio(colors.focusRing, bg)).toBeGreaterThanOrEqual(WCAG.ui);
  });

  it('documente la limite de la bordure dense : borderStrong ne suffit pas pour une bordure de contrôle', () => {
    expect(ratio(colors.borderStrong, colors.bg)).toBeLessThan(WCAG.ui);
  });

  it('la route et les marqueurs ressortent sur la carte', () => {
    expect(ratio(mapPalette.route, mapPalette.land)).toBeGreaterThanOrEqual(WCAG.ui);
    expect(ratio(mapPalette.destination, mapPalette.land)).toBeGreaterThanOrEqual(WCAG.ui);
    expect(ratio(mapPalette.meetingPoint, mapPalette.land)).toBeGreaterThanOrEqual(WCAG.ui);
    expect(ratio(mapPalette.label, mapPalette.land)).toBeGreaterThanOrEqual(WCAG.text);
  });

  it('accent chaud (orange brique) : lisible en petit texte sur toutes les surfaces', () => {
    for (const [name, bg] of Object.entries(surfaces)) expect(ratio(colors.accentWarm, bg), name).toBeGreaterThanOrEqual(WCAG.text);
  });

  it('orange sur son fond clair : valeur Figma lisible, texte foncé dédié encore plus contrasté', () => {
    expect(ratio(colors.accentWarm, colors.accentWarmSoft)).toBeGreaterThanOrEqual(WCAG.text);
    expect(ratio(colors.onAccentWarmSoft, colors.accentWarmSoft)).toBeGreaterThanOrEqual(7);
    expect(ratio(colors.onAccent, colors.accentWarm)).toBeGreaterThanOrEqual(WCAG.text);
  });

  it('erreur : texte rouge sur la page, texte foncé sur son fond, blanc sur le rouge', () => {
    for (const [name, bg] of Object.entries(surfaces)) expect(ratio(colors.error, bg), name).toBeGreaterThanOrEqual(WCAG.text);
    expect(ratio(colors.error, colors.errorSoft)).toBeGreaterThanOrEqual(WCAG.text);
    expect(ratio(colors.onErrorSoft, colors.errorSoft)).toBeGreaterThanOrEqual(7);
    expect(ratio(colors.onError, colors.error)).toBeGreaterThanOrEqual(WCAG.text);
  });

  it('orange vif décoratif : jamais du texte (sous 3:1), mais distinct du fond de barre de progression', () => {
    expect(ratio(colors.accentWarmVivid, colors.bg)).toBeLessThan(WCAG.large);
    expect(ratio(colors.accentWarmVivid, colors.bg)).toBeGreaterThan(2);
  });

  it('texte discret et secondaire : 4,5:1 sur toutes les surfaces, y compris les fonds teintés', () => {
    for (const bg of [...Object.values(surfaces), colors.accentSoft, colors.accentWarmSoft, colors.errorSoft]) {
      expect(ratio(colors.textMuted, bg), bg).toBeGreaterThanOrEqual(WCAG.text);
    }
  });

  it('étiquette eyebrow (texte discret, 10 à 11 px) : au moins 4,5:1 sur toutes les surfaces', () => {
    for (const bg of Object.values(surfaces)) expect(ratio(colors.textMuted, bg), bg).toBeGreaterThanOrEqual(WCAG.text);
    expect(typography.eyebrow.size).toBeGreaterThanOrEqual(typography.size.eyebrowMin);
    expect(typography.size.eyebrowMin).toBeGreaterThanOrEqual(10);
    expect(typography.size.eyebrow).toBeLessThanOrEqual(11);
  });

  it('la carte reste lisible avec la palette recolorée', () => {
    expect(ratio(mapPalette.poiLabel, mapPalette.land)).toBeGreaterThanOrEqual(WCAG.text);
    expect(ratio(mapPalette.route, mapPalette.water)).toBeGreaterThanOrEqual(WCAG.ui);
    expect(ratio(mapPalette.route, mapPalette.road)).toBeGreaterThanOrEqual(WCAG.ui);
  });

  it('la bordure de champ reste d’au moins 3:1 sur les surfaces où un champ peut se trouver', () => {
    for (const bg of Object.values(surfaces)) expect(ratio(colors.borderControl, bg), bg).toBeGreaterThanOrEqual(WCAG.ui);
  });
});
