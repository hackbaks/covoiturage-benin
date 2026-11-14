import { readFileSync } from 'node:fs';
import path from 'node:path';

/**
 * Modules métier copiés de l'application mobile (projet npm autonome : il ne peut pas les partager).
 * Seuls les chemins d'import diffèrent ; le contrôle de dérive compare donc les fichiers après réécriture de ces chemins.
 */
const ROOT = path.resolve(__dirname, '../../..');
export const HEADER = /^\/\*[\s\S]*?\*\/\n/;

/** Réécriture des imports du mobile vers ceux du web. */
export const toWebImports = (source: string): string =>
  source
    .replace(/from '\.\.\/api\/types'/g, "from './api-types'")
    .replace(/from '\.\.\/api\/features'/g, "from './endpoints-features'")
    .replace(/from '\.\.\/lib\/(\w+)'/g, "from './$1'")
    .replace(/from '\.\.\/ui\/PlaceField'/g, "from './places'");

export function readMobile(rel: string): string {
  return readFileSync(path.join(ROOT, '../mobile/src', rel), 'utf8');
}

export function readWeb(rel: string): string {
  return readFileSync(path.join(ROOT, 'src', rel), 'utf8');
}

/** Contenu du fichier web sans son en-tête explicatif. */
export const webBody = (rel: string): string => readWeb(rel).replace(HEADER, '');
