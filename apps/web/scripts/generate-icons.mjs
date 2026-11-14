#!/usr/bin/env node
/**
 * Génère les icônes de la PWA (public/icons) à partir des tokens du design system.
 * Usage : node --experimental-strip-types scripts/generate-icons.mjs  (nécessite Playwright et Chromium).
 * Les PNG sont versionnés : ce script ne sert qu'à les régénérer.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { colors } from '../../../packages/design-system/src/tokens.ts';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const out = fileURLToPath(new URL('../public/icons/', import.meta.url));
mkdirSync(out, { recursive: true });

// Le motif reste dans la zone de sécurité centrale (80 %) pour l'icône « maskable ».
const svg = (size, inset) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
<rect width="512" height="512" fill="${colors.accent}"/>
<g transform="translate(${inset} ${inset}) scale(${(512 - 2 * inset) / 512})" fill="none" stroke="${colors.bg}" stroke-width="28" stroke-linecap="square">
<path d="M96 352 L96 208 Q96 160 144 160 L368 160 Q416 160 416 208 L416 352"/>
<circle cx="176" cy="352" r="40" fill="${colors.accent}"/>
<circle cx="336" cy="352" r="40" fill="${colors.accent}"/>
</g></svg>`;

writeFileSync(out + 'icon.svg', svg(512, 0));
const browser = await chromium.launch();
const jobs = [
  ['icon-192.png', 192, 40],
  ['icon-512.png', 512, 40],
  ['icon-maskable-512.png', 512, 96],
  ['apple-touch-icon.png', 180, 40],
];
for (const [name, size, inset] of jobs) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<body style="margin:0">${svg(size, inset)}</body>`);
  await page.screenshot({ path: out + name });
  await page.close();
}
await browser.close();
