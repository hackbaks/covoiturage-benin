import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { profileBody } from '@/lib/profile';

describe('Modification du profil', () => {
  it('exige un prénom, même rempli d’espaces', () => {
    expect(profileBody({ firstName: '', lastName: 'Dossou', district: '' })).toEqual({ ok: false, error: 'Le prénom est obligatoire.' });
    expect(profileBody({ firstName: '   ', lastName: '', district: '' })).toEqual({ ok: false, error: 'Le prénom est obligatoire.' });
  });

  it('nettoie les espaces et omet les champs facultatifs vides (l’API refuse les chaînes vides)', () => {
    expect(profileBody({ firstName: ' Awa ', lastName: '  ', district: '' })).toEqual({ ok: true, body: { firstName: 'Awa', lastName: undefined, district: undefined } });
    expect(profileBody({ firstName: 'Awa', lastName: ' Dossou ', district: ' Akpakpa ' })).toEqual({ ok: true, body: { firstName: 'Awa', lastName: 'Dossou', district: 'Akpakpa' } });
  });
});


describe('Liens du profil', () => {
  const view = readFileSync(path.resolve(__dirname, '../components/profile/ProfileView.tsx'), 'utf8');

  it('chaque lien interne du profil mène à une page qui existe', () => {
    const hrefs = [...view.matchAll(/href="(\/app\/[^"]+)"/g)].map((m) => m[1]);
    expect(hrefs.length).toBeGreaterThanOrEqual(4);
    for (const href of hrefs) {
      const segments = href.replace('/app/', '').split('/');
      // /app/legal/TERMS → app/app/(connecte)/legal/[document]/page.tsx
      const dirs = [path.resolve(__dirname, '../app/app/(connecte)', ...segments), path.resolve(__dirname, '../app/app/(connecte)', ...segments.slice(0, -1), '[document]')];
      expect(dirs.some((d) => { try { return readFileSync(path.join(d, 'page.tsx'), 'utf8').length > 0; } catch { return false; } }), href).toBe(true);
    }
  });
});
