#!/usr/bin/env node
/**
 * Génère apps/mobile/src/design/tokens.generated.ts à partir du package (source unique des valeurs).
 *
 * Le mobile est un projet npm autonome (hors espace de travail pnpm) : il ne peut pas dépendre du package par
 * `workspace:*`. Plutôt que de recopier des couleurs à la main, on génère un fichier de valeurs ; `--check` échoue
 * si ce fichier n'est plus à jour (utilisé par la CI et par test/behavior.test.ts).
 *
 *   node scripts/sync-mobile.mjs           écrit le fichier
 *   node scripts/sync-mobile.mjs --check   vérifie sans écrire (code de sortie 1 en cas d'écart)
 */
import { createRequire } from 'node:module';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = path.resolve(here, '../src');
const target = path.resolve(here, '../../../apps/mobile/src/design/tokens.generated.ts');
const require = createRequire(import.meta.url);
const ts = require('typescript');

/** Charge un module TypeScript du package en le transpilant en CommonJS (les imports relatifs sont résolus dans `src`). */
const cache = new Map();
function load(name) {
  if (cache.has(name)) return cache.get(name).exports;
  const file = path.join(src, `${name}.ts`);
  const js = ts.transpileModule(readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const mod = { exports: {} };
  cache.set(name, mod);
  const localRequire = (request) => (request.startsWith('./') ? load(request.slice(2)) : require(request));
  vm.runInNewContext(`(function (exports, require, module) {${js}\n})`, { console })(mod.exports, localRequire, mod);
  return mod.exports;
}

const tokens = load('tokens');
const motionModule = load('motion');
const maps = load('maps');
const status = load('status');
const native = load('native');

const json = (value) => JSON.stringify(value, null, 2);

export function render() {
  return `/* GÉNÉRÉ par packages/design-system/scripts/sync-mobile.mjs — ne pas modifier à la main.
 * Pour changer une valeur : modifier packages/design-system/src, puis lancer \`pnpm --filter @covoiturage/design-system sync:mobile\`. */

export const colors = ${json(tokens.colors)} as const;

export const palette = ${json(tokens.palette)} as const;

export const spacing = ${json(tokens.spacing)} as const;

export const radius = ${json(tokens.radius)} as const;

export const controlSize = ${json(tokens.controlSize)} as const;

export const zIndex = ${json(tokens.zIndex)} as const;

export const typographyNative = ${json({ ...tokens.typography.native, size: tokens.typography.size, mobile: tokens.typography.mobile, lineHeight: tokens.typography.lineHeight })} as const;

export const motion = ${json(motionModule.motion)} as const;

export const mapPalette = ${json(maps.mapPalette)} as const;

export const googleMapsFallbackStyle = ${json(maps.googleMapsFallbackStyle)} as const;

export const statusTone = ${json(status.statusTone)} as const;

export const statusLabel = ${json(status.statusLabel)} as const;

export const lightTheme = ${json(native.lightTheme)} as const;

export const headerShadow = ${json(native.headerShadow)} as const;

export const typographyEyebrow = ${json(tokens.typography.eyebrow)} as const;

export const fontFamiliesLoaded = ${json(native.fontFamilies(true))} as const;
`;
}

const next = render();
if (process.argv.includes('--check')) {
  const current = existsSync(target) ? readFileSync(target, 'utf8') : '';
  if (current.replace(/\r\n/g, '\n') !== next) {
    console.error('apps/mobile/src/design/tokens.generated.ts n’est plus à jour : lancer « pnpm --filter @covoiturage/design-system sync:mobile ».');
    process.exit(1);
  }
  console.log('Tokens mobiles à jour.');
} else {
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, next);
  console.log(`Écrit : ${path.relative(process.cwd(), target)}`);
}
