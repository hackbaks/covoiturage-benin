import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { PresignedUpload } from '@/lib/api-types';
import { checkFile, DOCUMENT_TYPES, IMAGE_TYPES, isLocalError, MAX_UPLOAD_BYTES, uploadFile } from '@/lib/upload';

import { FilePicker } from '@/components/ui/FilePicker';

const file = (type: string, size = 1000, name = 'f') => ({ type, size, name });
const slot: PresignedUpload = { key: 'cles/abc', url: 'https://stockage.exemple/b', fields: { key: 'cles/abc' }, expiresInSeconds: 300 };

describe('Vérification d’un fichier avant l’envoi', () => {
  it('accepte JPEG, PNG et PDF pour un document, JPEG et PNG pour une photo', () => {
    for (const t of DOCUMENT_TYPES) expect(checkFile(file(t), DOCUMENT_TYPES)).toEqual({ ok: true, contentType: t });
    expect(checkFile(file('application/pdf'), IMAGE_TYPES)).toMatchObject({ ok: false });
    expect(checkFile(file('IMAGE/JPEG'), IMAGE_TYPES)).toEqual({ ok: true, contentType: 'image/jpeg' });
  });

  it('refuse au-delà de 5 Mo, un fichier vide et un format inconnu', () => {
    expect(checkFile(file('image/png', MAX_UPLOAD_BYTES + 1), IMAGE_TYPES)).toEqual({ ok: false, error: 'Fichier trop lourd (5 Mo maximum).' });
    expect(checkFile(file('image/png', MAX_UPLOAD_BYTES), IMAGE_TYPES)).toMatchObject({ ok: true });
    expect(checkFile(file('image/png', 0), IMAGE_TYPES)).toEqual({ ok: false, error: 'Ce fichier est vide.' });
    expect(checkFile(file('application/zip'), DOCUMENT_TYPES)).toEqual({ ok: false, error: 'Format non accepté : choisis une image JPEG, PNG ou un PDF.' });
    expect(checkFile(file('text/html'), IMAGE_TYPES)).toEqual({ ok: false, error: 'Format non accepté : choisis une image JPEG ou PNG.' });
    expect(checkFile(file(''), IMAGE_TYPES)).toMatchObject({ ok: false });
  });

  it('explique le format HEIC des iPhone', () => {
    const r = checkFile(file('image/heic'), IMAGE_TYPES);
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.error).toContain('HEIC');
  });
});

describe('Envoi vers le stockage signé', () => {
  it('demande l’autorisation avec le bon type, envoie le fichier et renvoie la clé', async () => {
    const slotFn = vi.fn().mockResolvedValue(slot);
    const send = vi.fn().mockResolvedValue(undefined);
    const f = new File(['x'], 'cni.pdf', { type: 'application/pdf' });
    expect(await uploadFile(f, DOCUMENT_TYPES, slotFn, send)).toBe('cles/abc');
    expect(slotFn).toHaveBeenCalledWith('application/pdf');
    expect(send).toHaveBeenCalledWith(slot, f);
  });

  it('ne demande rien au serveur pour un fichier refusé', async () => {
    const slotFn = vi.fn();
    await expect(uploadFile(new File(['x'], 'a.zip', { type: 'application/zip' }), DOCUMENT_TYPES, slotFn, vi.fn())).rejects.toThrow('Format non accepté');
    expect(slotFn).not.toHaveBeenCalled();
  });

  it('une erreur locale se distingue d’une erreur de l’API', () => {
    expect(isLocalError(new Error('Fichier trop lourd'))).toBe(true);
    class ApiLike extends Error { constructor() { super('x'); this.name = 'ApiError'; } }
    expect(isLocalError(new ApiLike())).toBe(false);
    expect(isLocalError('texte')).toBe(false);
  });
});

describe('Sélecteur de fichier', () => {
  it('bouton visible, entrée native masquée aux lecteurs d’écran, types acceptés transmis', () => {
    const html = renderToStaticMarkup(<FilePicker title="Ajouter le document" accept="image/jpeg,image/png,application/pdf" onPick={() => undefined} />);
    expect(html).toContain('Ajouter le document');
    expect(html).toContain('type="file"');
    expect(html).toContain('accept="image/jpeg,image/png,application/pdf"');
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain('capture');
  });

  it('peut ouvrir directement l’appareil photo', () => {
    expect(renderToStaticMarkup(<FilePicker title="Prendre une photo" accept="image/*" capture onPick={() => undefined} />)).toMatch(/capture="environment"/);
  });
});
