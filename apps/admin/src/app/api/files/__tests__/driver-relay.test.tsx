import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { DriverDocuments } from '@/components/DriverDocuments';
import { EP } from '@/lib/endpoints';
import { GET } from '../driver/[id]/[docId]/route';

const DRIVER = '3f2b8c1e-9a4d-4e6f-8b7a-1c2d3e4f5a6b';
const DOC = '7a1c2d3e-4f5a-4b6c-9d8e-0f1a2b3c4d5e';
const SIGNED = 'https://s3.example.test/bucket/doc.jpg?X-Amz-Signature=secret';

const call = (id: string, docId: string, cookie = 'cb_access=tok') =>
  GET(new NextRequest(`http://admin.test/api/files/driver/${id}/${docId}`, { headers: cookie ? { cookie } : {} }), { params: Promise.resolve({ id, docId }) });

afterEach(() => vi.unstubAllGlobals());

describe('relais /api/files/driver/[id]/[docId]', () => {
  it("expose le chemin de l'API des pièces conducteur", () => {
    expect(EP.driverDocumentUrl(DRIVER, DOC)).toBe(`/admin/drivers/${DRIVER}/documents/${DOC}/url`);
  });

  it('refuse un identifiant invalide (400) sans appeler l’API', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    for (const [a, b] of [['abc', DOC], [DRIVER, '../x'], [DRIVER, 'x'], ['', '']]) {
      expect((await call(a, b)).status).toBe(400);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('relaie le fichier avec des en-têtes stricts, sans jamais exposer le lien signé', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ url: SIGNED, expiresInSeconds: 120 }), { status: 200 }))
      .mockResolvedValueOnce(new Response('IMG', { status: 200, headers: { 'content-type': 'image/jpeg' } }));
    vi.stubGlobal('fetch', fetchMock);
    const res = await call(DRIVER, DOC);
    expect(String(fetchMock.mock.calls[0][0])).toContain(`/admin/drivers/${DRIVER}/documents/${DOC}/url`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/jpeg');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(JSON.stringify([...res.headers])).not.toContain('X-Amz');
  });

  it('renvoie 403 / 404 lisibles quand l’API refuse', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 403 })));
    expect((await call(DRIVER, DOC)).status).toBe(403);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}', { status: 404 })));
    expect((await call(DRIVER, DOC)).status).toBe(404);
  });

  it('redirige vers la connexion sans session', async () => {
    vi.stubGlobal('fetch', vi.fn());
    const res = await call(DRIVER, DOC, '');
    expect(res.headers.get('location')).toBe('http://admin.test/login');
  });
});

describe('DriverDocuments', () => {
  const doc = { id: DOC, type: 'LICENSE', status: 'PENDING', expiresAt: '2020-01-01T00:00:00Z', reviewNote: null, createdAt: '2026-01-01T00:00:00Z' };
  // Même si l'API renvoyait encore un champ `url`, il ne doit jamais atteindre le HTML.
  const docs = [{ ...doc, url: SIGNED }];
  it('ne rend aucune URL signée : seulement le lien du relais', () => {
    const out = renderToStaticMarkup(<DriverDocuments driverId={DRIVER} documents={docs} canOpen />);
    expect(out).toContain(`href="/api/files/driver/${DRIVER}/${DOC}"`);
    expect(out).not.toContain('X-Amz');
    expect(out).not.toContain('s3.example.test');
    expect(out).toContain('Expirée');
  });
  it('masque le lien aux rôles sans droit', () => {
    const out = renderToStaticMarkup(<DriverDocuments driverId={DRIVER} documents={docs} canOpen={false} />);
    expect(out).not.toContain('/api/files/driver');
    expect(out).toContain('Réservé à la vérification');
  });
});
