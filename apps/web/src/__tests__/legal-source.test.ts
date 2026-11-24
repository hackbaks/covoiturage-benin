import { describe, expect, it, vi } from 'vitest';
import { hasPlaceholders, loadSiteLegal, textsValidated } from '@/lib/legal-source';

const apiText = (over = {}) => ({ document: 'TERMS', title: 'Conditions (API)', version: '2.0', paragraphs: ['Article un.'], validated: true, ...over });
const ok = (body: unknown) => vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));

describe('textes juridiques du site : source unique = API', () => {
  it('affiche le texte courant de l’API, avec sa version, et le marque validé quand il l’est', async () => {
    const t = await loadSiteLegal('conditions', ok([apiText()]));
    expect(t).toMatchObject({ title: 'Conditions (API)', version: '2.0', paragraphs: ['Article un.'], validated: true, source: 'api' });
  });
  it('un texte contenant un champ « [ … ] » n’est jamais présenté comme validé, même si l’API le dit', async () => {
    const t = await loadSiteLegal('conditions', ok([apiText({ paragraphs: ['Société : [raison sociale].'] })]));
    expect(t.validated).toBe(false);
  });
  it('un texte non validé reste provisoire', async () => {
    expect((await loadSiteLegal('conditions', ok([apiText({ validated: false })]))).validated).toBe(false);
  });
  it('prend le bon document pour chaque page', async () => {
    const list = [apiText(), apiText({ document: 'PRIVACY', title: 'Confidentialité (API)' }), apiText({ document: 'DRIVER_CHARTER', title: 'Charte (API)' })];
    expect((await loadSiteLegal('confidentialite', ok(list))).title).toBe('Confidentialité (API)');
    expect((await loadSiteLegal('charte', ok(list))).title).toBe('Charte (API)');
  });
  it('API injoignable, en erreur ou réponse inattendue : copie locale, toujours provisoire', async () => {
    for (const f of [vi.fn().mockRejectedValue(new Error('réseau')), vi.fn().mockResolvedValue(new Response('x', { status: 500 })), ok({ pas: 'une liste' }), ok([{ document: 'TERMS', title: 3 }])]) {
      const t = await loadSiteLegal('conditions', f);
      expect(t.source).toBe('copie');
      expect(t.validated).toBe(false);
      expect(t.paragraphs.length).toBeGreaterThan(3);
    }
  });
  it('hasPlaceholders / textsValidated', () => {
    expect(hasPlaceholders(['Rien à compléter.', 'Option [a] ok'])).toBe(false);
    expect(hasPlaceholders(['Adresse : [adresse complète]'])).toBe(true);
    expect(textsValidated({ LEGAL_TEXTS_VALIDATED: 'true' })).toBe(true);
    expect(textsValidated({ LEGAL_TEXTS_VALIDATED: 'false' })).toBe(false);
    expect(textsValidated({})).toBe(false);
  });
});
