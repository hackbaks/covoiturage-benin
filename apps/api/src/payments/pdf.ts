/**
 * Générateur PDF minimal (texte seul, police Helvetica standard, aucune dépendance) pour les reçus et les exports.
 * Le texte est encodé en WinAnsi (latin1) ; tout caractère hors de cette plage est remplacé par « ? ».
 */
const PAGE = { width: 595, height: 842, margin: 50, lineHeight: 14, fontSize: 10 } as const;
const LINES_PER_PAGE = Math.floor((PAGE.height - 2 * PAGE.margin) / PAGE.lineHeight);

function pdfText(s: string): string {
  const safe = Array.from(s)
    .map((c) => (c.codePointAt(0)! <= 0xff ? c : '?'))
    .join('');
  return safe.replace(/[\\()]/g, (c) => `\\${c}`).replace(/[\r\n]+/g, ' ');
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out.length > 0 ? out : [[]];
}

export function buildPdf(title: string, lines: readonly string[]): Buffer {
  // Titre en tête de la première page, puis le contenu ; chaque page garde le titre en rappel.
  const bodyPerPage = LINES_PER_PAGE - 2;
  const pages = chunk(lines, bodyPerPage);
  const objects: string[] = [];
  // 1 = catalogue, 2 = pages, 3 = police ; page i : objet 4 + 2i (page) et 5 + 2i (contenu).
  const kids = pages.map((_, i) => `${4 + 2 * i} 0 R`).join(' ');
  objects.push('<< /Type /Catalog /Pages 2 0 R >>');
  objects.push(`<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`);
  objects.push('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  pages.forEach((body, i) => {
    const y = PAGE.height - PAGE.margin;
    const text = [pdfText(`${title} - page ${i + 1}/${pages.length}`), '', ...body.map(pdfText)]
      .map((l) => `(${l}) '`)
      .join('\n');
    const content = `BT /F1 ${PAGE.fontSize} Tf ${PAGE.lineHeight} TL ${PAGE.margin} ${y} Td\n${text}\nET`;
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5 + 2 * i} 0 R >>`);
    objects.push(`<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`);
  });

  let out = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((o, i) => {
    offsets.push(Buffer.byteLength(out, 'latin1'));
    out += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  out += offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('');
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, 'latin1');
}
