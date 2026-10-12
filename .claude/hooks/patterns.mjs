/**
 * Motifs partagés par le garde-fou (design-guard.mjs) et par le test packages/design-system/test/usage.test.ts :
 * une seule définition de « valeur écrite en dur ».
 */

/** Couleur hexadécimale ou rgb() utilisée comme valeur (entre guillemets, après « : » ou dans une parenthèse) ; ignore `#ancre` et `#id {`. */
export const HARD_CODED_COLOR = /(['"`]|:\s*|\(\s*|,\s*)#[0-9a-fA-F]{3,8}\b(?!\s*\{)|\brgba?\(/;

/** Famille de police étrangère à la référence (Geist, JetBrains Mono), cherchée seulement là où une police est déclarée. */
export const FOREIGN_FONT = /(fontFamily|font-family|font:)[^;\n]*\b(Inter|Roboto|Arial|Helvetica|Poppins|Open Sans)\b/;

/** Renvoie la liste des écarts d'une ligne de code (vide si aucun). */
export function violations(line) {
  const out = [];
  if (HARD_CODED_COLOR.test(line.replace(/&#\d+;/g, ''))) out.push('couleur écrite en dur');
  if (FOREIGN_FONT.test(line)) out.push('police étrangère à la référence');
  return out;
}
