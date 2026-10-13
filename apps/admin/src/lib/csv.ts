/**
 * CSV sûr, aligné sur l'API (apps/api/src/admin/csv.ts) : une cellule qui commence par = + - @ (ou tabulation / retour
 * chariot) est préfixée d'une apostrophe pour ne jamais être interprétée comme une formule par un tableur.
 */
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = value instanceof Date ? value.toISOString() : typeof value === 'object' ? JSON.stringify(value) : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[",\n\r;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(columns: string[], rows: Record<string, unknown>[]): string {
  const head = columns.map(csvCell).join(',');
  const body = rows.map((r) => columns.map((c) => csvCell(r[c])).join(','));
  // BOM UTF-8 : Excel affiche correctement les accents.
  return `﻿${[head, ...body].join('\r\n')}\r\n`;
}
