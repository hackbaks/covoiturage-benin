import { describe, expect, it } from 'vitest';
import { jsonFile } from '@/lib/download';

describe('Export des données personnelles', () => {
  it('fabrique un fichier JSON indenté, en UTF-8, sans rien perdre des accents', () => {
    const f = jsonFile('mes-donnees.json', { profile: { firstName: 'Éloïse' }, n: 1 });
    expect(f.name).toBe('mes-donnees.json');
    expect(f.type).toContain('application/json');
    expect(f.text).toContain('Éloïse');
    expect(f.text).toContain('\n  "profile"');
    expect(JSON.parse(f.text)).toEqual({ profile: { firstName: 'Éloïse' }, n: 1 });
  });
});
