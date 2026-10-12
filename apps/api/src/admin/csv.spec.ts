import { csvCell, toCsv } from './csv';

describe('csvCell', () => {
  it.each(['=SOMME(A1:A9)', '+33123456789', '-2+3', '@cmd', '\tcmd'])('neutralise une formule : %s', (v) => {
    expect(csvCell(v).startsWith("'")).toBe(true);
  });

  it('échappe guillemets, virgules et sauts de ligne', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('il a dit "oui"')).toBe('"il a dit ""oui"""');
    expect(csvCell('ligne1\nligne2')).toBe('"ligne1\nligne2"');
  });

  it('formate dates, nombres, null et objets', () => {
    expect(csvCell(new Date('2026-10-12T08:00:00Z'))).toBe('2026-10-12T08:00:00.000Z');
    expect(csvCell(1500)).toBe('1500');
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell({ a: 1 })).toBe('"{""a"":1}"');
  });

  it('une formule dangereuse reste neutralisée même entre guillemets', () => {
    expect(csvCell('=HYPERLINK("http://x","clic")')).toBe('"\'=HYPERLINK(""http://x"",""clic"")"');
  });
});

describe('toCsv', () => {
  it('écrit l’en-tête, les lignes et le BOM', () => {
    const csv = toCsv(['id', 'nom'], [{ id: 1, nom: 'Awa' }, { id: 2, nom: '=1+1' }]);
    expect(csv.startsWith('﻿id,nom\r\n1,Awa\r\n2,\'=1+1')).toBe(true);
    expect(csv.endsWith('\r\n')).toBe(true);
  });
  it('ignore les colonnes non demandées (pas de fuite de champs)', () => {
    expect(toCsv(['id'], [{ id: 1, phone: '+22901' }])).not.toContain('+22901');
  });
});
