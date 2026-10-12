import { describe, expect, it } from 'vitest';
import { decodeFlash, encodeFlash, FLASH_MAX_AGE } from '../flash';

describe('flash', () => {
  it('fait un aller-retour, accents compris, avec un identifiant', () => {
    const f = decodeFlash(encodeFlash({ type: 'ok', text: 'Dossier validé : prêt à publier.' }))!;
    expect(f).toMatchObject({ type: 'ok', text: 'Dossier validé : prêt à publier.' });
    expect(f.id).toMatch(/^[a-z0-9]+$/);
  });

  it('deux messages identiques ont des identifiants différents (le second est bien réaffiché)', () => {
    const a = decodeFlash(encodeFlash({ type: 'ok', text: 'Paramètre enregistré.' }))!;
    const b = decodeFlash(encodeFlash({ type: 'ok', text: 'Paramètre enregistré.' }))!;
    expect(a.id).not.toBe(b.id);
  });

  it('ignore un message périmé : un vieux cookie ne réapparaît jamais', () => {
    const raw = encodeFlash({ type: 'ok', text: 'ancien' });
    expect(decodeFlash(raw, Date.now() + (FLASH_MAX_AGE - 1) * 1000)).not.toBeNull();
    expect(decodeFlash(raw, Date.now() + (FLASH_MAX_AGE + 1) * 1000)).toBeNull();
  });

  it('ignore un cookie absent, altéré ou de forme inattendue', () => {
    expect(decodeFlash(undefined)).toBeNull();
    expect(decodeFlash('%7Bpas du json')).toBeNull();
    expect(decodeFlash(encodeURIComponent(JSON.stringify({ type: 'danger', text: 'x' })))).toBeNull();
    expect(decodeFlash(encodeURIComponent(JSON.stringify({ type: 'ok', text: '' })))).toBeNull();
    expect(decodeFlash(encodeURIComponent(JSON.stringify({ type: 'ok', text: 42 })))).toBeNull();
  });

  it('limite la longueur affichée', () => {
    expect(decodeFlash(encodeFlash({ type: 'err', text: 'x'.repeat(1000) }))!.text).toHaveLength(300);
  });
});
