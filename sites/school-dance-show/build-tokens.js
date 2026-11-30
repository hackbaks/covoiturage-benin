// Génère tokens.css et tokens.json depuis theme.json, puis valide les contrastes WCAG.
// Usage : node build-tokens.js
const fs = require('fs');
const path = require('path');
const dir = __dirname;
const t = require(path.join(dir, 'theme.json'));

const vars = (o) => Object.entries(o).map(([k, v]) => '--' + k + ':' + v).join(';');
const a = t.atmosphere, s = a.strength;
const pat = {
  rays: 'repeating-conic-gradient(from 0deg at ' + a.origin + ',rgba(255,255,255,' + s + ') 0 4deg,transparent 4deg 8deg)',
  dots: 'radial-gradient(rgba(255,255,255,' + s + ') 1.5px,transparent 1.5px) 0 0/22px 22px',
  none: 'linear-gradient(transparent,transparent)'
}[a.pattern];

const css = ':root{' + vars(t.colors) + ';--font-display:' + t.fonts.display.stack + ';--font-body:' + t.fonts.body.stack +
  ';--r-card:' + t.surfaces.radius + 'px;--blur:' + t.surfaces.blur + 'px;--fill:' + t.surfaces.fill +
  ';--pattern:' + pat + ';' + vars(t.motion.vars) + '}\n';
fs.writeFileSync(path.join(dir, 'tokens.css'), css);
fs.writeFileSync(path.join(dir, 'tokens.json'), JSON.stringify(t.colors, null, 2));

// --- Contrastes WCAG ---
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (x, y) => { const [h, l] = [lum(x), lum(y)].sort((p, q) => q - p); return (h + 0.05) / (l + 0.05); };
const c = t.colors;
const checks = [
  ['text / bg-deep', c.text, c['bg-deep'], 4.5],
  ['text / bg-mid', c.text, c['bg-mid'], 4.5],
  ['accent-1 / bg-deep', c['accent-1'], c['bg-deep'], 4.5],
  ['accent-2 / bg-deep', c['accent-2'], c['bg-deep'], 4.5],
  ['on-cta / cta (gros texte)', c['on-cta'], c.cta, 3],
  ['bg-deep / accent-1 (marquee)', c['bg-deep'], c['accent-1'], 4.5]
];
let ok = true;
const rows = checks.map(([n, f, b, min]) => {
  const r = ratio(f, b); const pass = r >= min; ok = ok && pass;
  return '| ' + n + ' | ' + r.toFixed(2) + ' | ≥ ' + min + ' | ' + (pass ? 'OK' : 'ÉCHEC') + ' |';
});
const table = '| Rôle | Ratio | Seuil | Résultat |\n|---|---|---|---|\n' + rows.join('\n') + '\n';
fs.writeFileSync(path.join(dir, 'contrastes.md'), '# Contrastes WCAG\n\n' + table +
  '\nbg-glow est réservé au décor : le texte courant n\'y vit pas.\n');
console.log(table);
process.exit(ok ? 0 : 1);
