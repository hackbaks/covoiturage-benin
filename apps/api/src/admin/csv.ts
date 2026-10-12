/**
 * Export CSV sûr. Une cellule qui commence par = + - @ (ou tabulation / retour chariot) peut être
 * interprétée comme une formule par Excel ou LibreOffice (« injection CSV ») : on la neutralise
 * en la préfixant d'une apostrophe. Les guillemets, virgules et sauts de ligne sont échappés.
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
