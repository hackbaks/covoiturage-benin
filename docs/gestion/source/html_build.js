// Rendu HTML noir et blanc, mise en page de rapport scientifique, imprimé en PDF par Edge.
// Usage : node html_build.js sortie.html [pages.json]
const fs = require('fs');
const path = require('path');
const out = process.argv[2];
const contentPath = process.argv[3] || path.join(__dirname, 'content.js');
const pages = process.argv[4] && fs.existsSync(process.argv[4]) ? JSON.parse(fs.readFileSync(process.argv[4], 'utf8')) : {};
const meta = { kicker: 'DOSSIER DE CONSULTATION', title: '', subtitle: '', who: '[Nom de la société — en cours de création]', version: 'Version 1.0 — 12 octobre 2026', conf: '', header: 'Dossier de consultation — plateforme de partage de trajets, Bénin', titlePage: true, toc: true, letter: false };

const AlignmentType = { JUSTIFIED: 'justify', LEFT: 'left', CENTER: 'center' };
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const inline = (t) => esc(t).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[\s(« ])_([^_]+)_/g, '$1<i>$2</i>').replace(/\n/g, '<br>');

const body = [];
const headings = [];
let tableCount = 0, figureCount = 0;
const add = (...x) => body.push(...x);

function p(text, o = {}) {
  const cls = [o.align === 'left' ? 'left' : '', o.size && o.size <= 18 ? 'xs' : o.size && o.size <= 21 ? 's' : ''].filter(Boolean).join(' ');
  const st = o.indent ? ` style="margin-left:${(o.indent.left || 0) / 56.7}mm;${o.indent.right ? `margin-right:${o.indent.right / 56.7}mm;` : ''}${o.indent.hanging ? `text-indent:-${o.indent.hanging / 56.7}mm;` : ''}"` : '';
  const extra = (o.keepNext ? 'break-after:avoid;' : '') + (o.after !== undefined ? `margin-bottom:${(o.after / 56.7).toFixed(1)}mm;` : '') + (o.before ? `margin-top:${(o.before / 56.7).toFixed(1)}mm;` : '');
  const style = st ? st.replace(/"$/, extra + '"') : extra ? ` style="${extra}"` : '';
  return `<p class="${cls}"${style}>${inline(text)}</p>`;
}
const bullet = (t) => ({ list: 'ul', html: `<li>${inline(t)}</li>` });
const num = (t) => ({ list: 'ol', html: `<li>${inline(t)}</li>` });
const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-');
function h1(label, text, o = {}) {
  const key = `${label} ${text}`.trim();
  headings.push({ level: 1, label, text, key });
  return `<h1 id="${slug(key)}"${o.pageBreak ? ' class="pb"' : ''}>${esc(`${label}${label ? '  ' : ''}${text}`)}</h1>`;
}
function h2(label, text) {
  const key = `${label} ${text}`.trim();
  headings.push({ level: 2, label, text, key });
  return `<h2 id="${slug(key)}">${esc(label)}&nbsp; ${esc(text)}</h2>`;
}
function caption(kind, text) {
  const n = kind === 'Tableau' ? ++tableCount : ++figureCount;
  return `<p class="cap"><b>${kind} ${n}.</b> ${inline(text)}</p>`;
}
const note = (t) => p(t, { size: 18, align: 'left' });
function table(widths, header, rows, o = {}) {
  const tot = widths.reduce((a, b) => a + b, 0);
  const col = widths.map((w) => `<col style="width:${((w / tot) * 100).toFixed(1)}%">`).join('');
  const al = (i) => (o.aligns?.[i] === 'center' ? ' class="c"' : '');
  const th = header.map((h, i) => `<th${al(i)}>${inline(h)}</th>`).join('');
  const tr = rows.map((r) => `<tr>${r.map((c, i) => `<td${al(i)}>${inline(String(c))}</td>`).join('')}</tr>`).join('');
  return `<table class="t"><colgroup>${col}</colgroup><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>`;
}
function figure1() {
  const bx = (t) => `<td class="bx">${t.split('\n').map((l, i) => (i === 0 ? `<b>${esc(l)}</b>` : esc(l))).join('<br>')}</td>`;
  const ar = (t) => `<td class="ar">${esc(t).replace(/\n/g, '<br>')}<br>&#8594;</td>`;
  return `<table class="fig"><tr>${bx('Conducteur\nvérifié (documents)\npublie un trajet prévu')}${ar('mise en\nrelation')}${bx('Plateforme\nintermédiaire technique\n(ne transporte pas)')}${ar('demande\nde place')}${bx('Passager\nréserve une place')}</tr></table>`;
}

const raw = (h) => h;
new Function('add', 'p', 'h1', 'h2', 'bullet', 'num', 'table', 'caption', 'note', 'figure1', 'AlignmentType', 'meta', 'raw', fs.readFileSync(contentPath, 'utf8'))(
  add, p, h1, h2, bullet, num, table, caption, note, figure1, AlignmentType, meta, raw);

const merged = [];
for (const b of body) {
  if (typeof b === 'object') {
    const last = merged[merged.length - 1];
    if (last && last.list === b.list) last.items.push(b.html);
    else merged.push({ list: b.list, items: [b.html] });
  } else merged.push(b);
}
const bodyHtml = merged.map((b) => (typeof b === 'string' ? b : `<${b.list} class="${b.list}">${b.items.join('')}</${b.list}>`)).join('\n');

const toc = headings.map((h) => `<div class="toc l${h.level}"><a href="#${slug(h.key)}">${esc(`${h.label}${h.label ? '  ' : ''}${h.text}`)}</a><span class="dots"></span><span class="pg">${pages[h.key] ?? ''}</span></div>`).join('\n');

const html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Dossier de consultation – covoiturage Bénin</title>
<style>
@page { size: A4; margin: 25mm;
  @top-right { content: '${meta.header}'; font: italic 9pt 'Times New Roman', serif; color:#000; border-bottom: .4pt solid #000; padding-bottom: 2mm; width: 100%; text-align: right; }
  @bottom-center { content: counter(page); font: 10pt 'Times New Roman', serif; color:#000; } }
@page :first { @top-right { content: none; border: 0 } @bottom-center { content: none } }
* { color:#000 !important; background:#fff !important; box-sizing:border-box }
html { font: 11pt/1.38 'Times New Roman', Times, serif; }
body { margin:0; hyphens:auto; }
p { margin: 0 0 3.2mm; text-align: justify; orphans:3; widows:3 }
p.left { text-align:left } p.s { font-size:10pt } p.xs { font-size:9pt }
h1 { font-size: 12pt; text-transform: uppercase; letter-spacing:.02em; margin: 9mm 0 4mm; break-after: avoid }
h1.pb { break-before: page; margin-top:0 }
h2 { font-size: 11pt; margin: 6mm 0 2.5mm; break-after: avoid }
ul.ul, ol.ol { margin: 0 0 3.2mm; padding-left: 9mm }
ul.ul { list-style: none } ul.ul li::before { content: '–'; position:absolute; margin-left:-5mm }
ol.ol { list-style: none; counter-reset: n } ol.ol li { counter-increment: n } ol.ol li::before { content: '(' counter(n) ')'; position:absolute; margin-left:-9mm }
li { margin-bottom: 1.6mm; text-align: justify; position: relative }
table.t { width:100%; border-collapse: collapse; font-size: 9.5pt; margin: 2mm 0 0; border-top: 1.2pt solid #000; border-bottom: 1.2pt solid #000 }
table.t th { text-align:left; border-bottom: .5pt solid #000; padding: 1.4mm 2mm; font-weight:bold }
table.t td { padding: 1.3mm 2mm; vertical-align: top; height: 7mm }
table.t tr { break-inside: avoid }
.c { text-align:center !important }
p.cap { font-size: 10pt; text-align: left; margin: 2mm 0 6mm }
table.fig { width:100%; border-collapse: collapse; margin: 3mm 0 0 }
td.bx { border: 1pt solid #000; text-align:center; padding: 3mm 2mm; width: 28%; font-size: 9.5pt }
td.ar { text-align:center; width: 8%; font-size: 8pt; vertical-align: middle }
.title { text-align:center; break-after: page }
.title .k { margin-top: 55mm; font-weight:bold; letter-spacing:.1em; font-size: 11pt }
.title hr { border:0; border-top: 1.2pt solid #000; margin: 4mm 0 }
.title .sub { font-style: italic; font-size: 13pt; margin-bottom: 55mm }
.title .who { margin-top: 6mm; font-size: 12pt } .title .conf { margin-top: 22mm; font-style: italic }
.toc { display:flex; align-items:baseline; font-size: 10pt; margin: 0 0 .6mm }
.toc.l1 { font-weight:bold; margin-top: 1.8mm } .toc.l2 { padding-left: 7mm }
.toc .dots { flex:1; border-bottom: 1pt dotted #000; margin: 0 1.5mm; transform: translateY(-1mm) }
.toc-title { font-weight:bold; font-size:12pt; margin-bottom: 5mm; text-transform: uppercase }
.tocpage { break-after: page }
a { text-decoration:none }
${meta.letter ? '@page { margin: 18mm 22mm; @top-right { content: none; border: 0 } @bottom-center { content: none } } html { font-size: 10.5pt } .lt p { text-align: left } .lt .r { text-align: right } .lt .b { margin-top: 8mm }' : ''}
</style></head><body class="${meta.letter ? 'lt' : ''}">
${meta.letter ? '' : `<section class="title"><div class="k">${esc(meta.kicker)}</div><hr>
<span style="display:block;font-size:18pt;font-weight:bold;margin:10mm 0 8mm;line-height:1.25">${esc(meta.title)}</span>
<div class="sub">${esc(meta.subtitle)}</div><hr>
<div class="who">${esc(meta.who)}</div><div>${esc(meta.version)}</div>
<div class="conf">${esc(meta.conf)}</div></section>`}
${meta.toc && !meta.letter ? `<section class="tocpage"><div class="toc-title">Table des matières</div>${toc}</section>` : ''}
${bodyHtml}
</body></html>`;
fs.writeFileSync(out, html);
fs.writeFileSync(out + '.headings.json', JSON.stringify(headings.map((h) => ({ key: h.key, text: `${h.label}${h.label ? '  ' : ''}${h.text}`, level: h.level }))));
console.log('ok', out, 'tableaux', tableCount, 'figures', figureCount);
