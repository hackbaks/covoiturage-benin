import { buildPdf } from './pdf';

const text = (b: Buffer) => b.toString('latin1');

describe('buildPdf', () => {
  it('produit un PDF valide avec en-tête, table xref et fin de fichier', () => {
    const s = text(buildPdf('Reçu', ['Ligne un', 'Ligne deux']));
    expect(s.startsWith('%PDF-1.4')).toBe(true);
    expect(s.trimEnd().endsWith('%%EOF')).toBe(true);
    expect(s).toContain('/Type /Catalog');
    expect(s).toContain('Ligne deux');
    const xrefAt = Number(/startxref\n(\d+)/.exec(s)?.[1]);
    expect(s.slice(xrefAt, xrefAt + 4)).toBe('xref');
  });

  it('échappe parenthèses et antislash, conserve les accents (WinAnsi) et remplace les caractères non pris en charge', () => {
    const s = text(buildPdf('T', ['a (b) \\ c', 'é à → 😀']));
    expect(s).toContain('a \\(b\\) \\\\ c');
    expect(buildPdf('T', ['é']).includes(Buffer.from([0xe9]))).toBe(true);
    expect(s).toContain('? ?');
    expect(s).not.toContain('😀');
  });

  it('pagine au-delà de la capacité d une page et déclare le bon nombre de pages', () => {
    const lines = Array.from({ length: 130 }, (_, i) => `Ligne ${i}`);
    const s = text(buildPdf('Long', lines));
    const pages = (s.match(/\/Type \/Page\b/g) ?? []).length;
    expect(pages).toBeGreaterThanOrEqual(3);
    expect(s).toContain(`/Count ${pages}`);
  });

  it('accepte une liste vide (une page)', () => {
    expect((text(buildPdf('Vide', [])).match(/\/Type \/Page\b/g) ?? []).length).toBe(1);
  });
});
