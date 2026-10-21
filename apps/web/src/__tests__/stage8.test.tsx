import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BookingModePage from '@/app/mode-reservation/page';
import CancellationRulesPage from '@/app/regles-annulation/page';
import BecomeDriverPage from '@/app/devenir-conducteur/page';
import DriverDocumentsPage from '@/app/pieces-conducteurs/page';
import WhereWeDrivePage from '@/app/ou-nous-roulons/page';
import TripDetailPage from '@/app/trajets/[id]/page';
import SearchPage from '@/app/recherche/page';
import { Footer } from '@/components/Footer';
import { CorridorMap } from '@/components/Stage8Map';
import { DEMO_TRIPS } from '@/data/demo-trips';
import { INFO_NAV } from '@/lib/site';
import { fetchCancellationPolicy, getPublic } from '@/lib/stage8-api';
import { bookingModeLabel, corridorLabel, documentLabel, formatMoney, parseCancellationPolicy, parseDocumentRequirements, tierRows } from '@/lib/stage8-format';

const render = (el: Parameters<typeof renderToStaticMarkup>[0]) => renderToStaticMarkup(el);
const COUNTRY = { id: 'c1', isoCode: 'BJ', name: 'Bénin', currencyCode: 'XOF', timezone: 'Africa/Porto-Novo' };
const CORRIDORS = [
  { id: 'k1', origin: { name: 'Cotonou', lat: 6.37, lng: 2.39 }, destination: { name: 'Porto-Novo', lat: 6.49, lng: 2.63 } },
  { id: 'k2', origin: { name: 'Porto-Novo', lat: 6.49, lng: 2.63 }, destination: { name: 'Cotonou', lat: 6.37, lng: 2.39 } },
];
const POLICY = { version: 3, tiers: [{ minHours: 24, penaltyPct: 0 }, { minHours: 2, penaltyPct: 10 }, { minHours: 0, penaltyPct: 50 }] };
const DOCS = { version: 2, driver: ['ID_CARD', 'DRIVING_LICENSE'], vehicle: ['VEHICLE_REGISTRATION', 'INSURANCE'], expiryRequired: ['INSURANCE'] };

/** Simule l'API par chemin ; `null` = réponse en erreur. */
function mockApi(routes: Record<string, unknown>) {
  vi.stubGlobal('fetch', async (url: string) => {
    const route = Object.keys(routes).find((r) => url.endsWith(r));
    const body = route ? routes[route] : null;
    if (body === null || body === undefined) return new Response('{}', { status: 500 });
    return new Response(JSON.stringify(body), { status: 200 });
  });
}
afterEach(() => vi.unstubAllGlobals());

describe('logique pure', () => {
  it('libellés lisibles des types de pièce, repli sur le type inconnu', () => {
    expect(documentLabel('DRIVING_LICENSE')).toBe('Permis de conduire');
    expect(documentLabel('INSURANCE')).toBe('Attestation d’assurance');
    expect(documentLabel('NOUVEAU_TYPE')).toBe('NOUVEAU_TYPE');
  });
  it('mode de réservation et montant dans la devise du trajet', () => {
    expect(bookingModeLabel('AUTOMATIC')).toBe('Confirmation immédiate');
    expect(bookingModeLabel('MANUAL')).toBe('Sur demande');
    expect(formatMoney(1500, 'XOF')).toBe('1 500 FCFA');
    expect(formatMoney(12, 'GHS')).toBe('12 GHS');
  });
  it('les paliers sont présentés du plus long au plus court délai', () => {
    const rows = tierRows([...POLICY.tiers].reverse());
    expect(rows.map((r) => r.window)).toEqual([
      'Plus de 24 heures avant le départ',
      'Entre 2 heures et 24 heures avant le départ',
      'Moins de 2 heures avant le départ, ou départ dépassé',
    ]);
    expect(rows[0].outcome).toBe('Remboursement intégral');
    expect(rows[2].outcome).toBe('Retenue de 50 %, remboursement de 50 %');
  });
  it('les réponses mal formées sont refusées', () => {
    expect(parseCancellationPolicy({ version: 1, tiers: [] })).toBeNull();
    expect(parseCancellationPolicy({ tiers: POLICY.tiers })).toBeNull();
    expect(parseCancellationPolicy(POLICY)).toEqual(POLICY);
    expect(parseDocumentRequirements({ version: 1, driver: [1] })).toBeNull();
    expect(parseDocumentRequirements(DOCS)).toEqual(DOCS);
    expect(corridorLabel(CORRIDORS[0])).toBe('Cotonou → Porto-Novo');
  });
  it('le client convertit tout échec en résultat d’erreur', async () => {
    mockApi({ '/cancellation-policy': null });
    expect((await fetchCancellationPolicy()).ok).toBe(false);
    vi.stubGlobal('fetch', async () => {
      throw new Error('réseau');
    });
    expect((await getPublic('/x', (r) => r)).ok).toBe(false);
  });
});

describe('D1 Où nous roulons', () => {
  it('liste les liaisons ouvertes, avec la carte et son équivalent texte', async () => {
    mockApi({ '/countries': [COUNTRY], '/countries/c1/corridors': CORRIDORS });
    const html = render(await WhereWeDrivePage());
    expect(html).toContain('Bénin');
    expect(html).toContain('<li>Cotonou → Porto-Novo</li>');
    expect(html).toContain('<svg');
    expect(html).toContain('aria-label="Carte schématique');
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  });
  it('état vide (aucun pays), liaisons vides et erreur', async () => {
    mockApi({ '/countries': [] });
    expect(render(await WhereWeDrivePage())).toContain('Aucun pays ouvert');
    mockApi({ '/countries': [COUNTRY], '/countries/c1/corridors': [] });
    expect(render(await WhereWeDrivePage())).toContain('Aucune liaison ouverte');
    mockApi({ '/countries': null });
    const err = render(await WhereWeDrivePage());
    expect(err).toContain('Liste indisponible');
    expect(err).not.toContain('<svg');
  });
});

describe('D2 Règles d’annulation', () => {
  it('affiche la version et les paliers, sans Reveal ni phrase juridique ajoutée', async () => {
    mockApi({ '/cancellation-policy': POLICY });
    const html = render(await CancellationRulesPage());
    expect(html).toContain('Version 3');
    expect(html).toContain('Remboursement intégral');
    expect(html).toContain('Retenue de 10 %');
    expect(html).not.toContain('ds-reveal');
    expect(html).not.toContain('entre en vigueur depuis');
  });
  it('affiche « en vigueur depuis le … » quand l’API donne la date d’effet', async () => {
    mockApi({ '/cancellation-policy': { ...POLICY, effectiveFrom: '2026-09-01T00:00:00.000Z' } });
    const html = render(await CancellationRulesPage());
    expect(html).toMatch(/Version 3, en vigueur depuis le 1(er|) septembre 2026/);
  });
  it('n’affiche pas de date pour la version par défaut (1970-01-01)', async () => {
    mockApi({ '/cancellation-policy': { ...POLICY, effectiveFrom: '1970-01-01T00:00:00.000Z' } });
    const html = render(await CancellationRulesPage());
    expect(html).toContain('Version 3');
    expect(html).not.toContain('en vigueur depuis');
    expect(html).not.toContain('1970');
  });
  it('affiche un état d’erreur', async () => {
    mockApi({ '/cancellation-policy': null });
    expect(render(await CancellationRulesPage())).toContain('Règles indisponibles');
  });
});

describe('D3 Mode de réservation', () => {
  it('présente les deux modes pour le passager et le conducteur', () => {
    const html = render(<BookingModePage />);
    expect(html).toContain('Confirmation immédiate');
    expect(html).toContain('Sur demande');
    expect(html).toContain('Pour le passager');
    expect(html).toContain('Pour le conducteur');
  });
});

describe('D4 et D6 Pièces demandées', () => {
  it('D4 : liste par pays avec libellés lisibles et expiration obligatoire', async () => {
    mockApi({ '/countries': [COUNTRY], '/countries/c1/document-requirements': DOCS });
    const html = render(await DriverDocumentsPage());
    expect(html).toContain('Permis de conduire');
    expect(html).toContain('Carte grise');
    expect(html).toContain('date d’expiration obligatoire');
    expect(html).toContain('version 2');
  });
  it('D4 : erreur globale, erreur d’un pays et aucun pays', async () => {
    mockApi({ '/countries': null });
    expect(render(await DriverDocumentsPage())).toContain('Liste indisponible');
    mockApi({ '/countries': [COUNTRY], '/countries/c1/document-requirements': null });
    expect(render(await DriverDocumentsPage())).toContain('Liste indisponible');
    mockApi({ '/countries': [] });
    expect(render(await DriverDocumentsPage())).toContain('Aucun pays ouvert');
  });
  it('D6 : la page conducteur ajoute la liste des pièces exigées', async () => {
    mockApi({ '/countries': [COUNTRY], '/countries/c1/document-requirements': DOCS });
    const html = render(await BecomeDriverPage());
    expect(html).toContain('Les pièces exigées dans votre pays');
    expect(html).toContain('Attestation d’assurance');
    expect(html).toContain('ds-reveal');
  });
});

describe('D5 Recherche et fiche trajet', () => {
  it('chaque trajet porte un mode de réservation et une devise', () => {
    for (const t of DEMO_TRIPS) {
      expect(['AUTOMATIC', 'MANUAL']).toContain(t.bookingMode);
      expect(t.currencyCode).toBe('XOF');
    }
  });
  it('la recherche et la fiche montrent la pastille du mode et le prix dans la devise', async () => {
    const list = render(await SearchPage({ searchParams: Promise.resolve({}) }));
    expect(list).toContain('Confirmation immédiate');
    expect(list).toContain('Sur demande');
    expect(list).toContain('1 500 FCFA');
    const detail = render(await TripDetailPage({ params: Promise.resolve({ id: 'demo-2' }) }));
    expect(detail).toContain('Sur demande');
    expect(detail).toContain('1 200 FCFA');
  });
});

describe('navigation et design system', () => {
  it('le pied de page relie les quatre pages et chacune existe', () => {
    const html = render(<Footer />);
    for (const item of INFO_NAV) {
      expect(html).toContain(`href="${item.href}"`);
      expect(readFileSync(path.resolve(__dirname, '../app', item.href.slice(1), 'page.tsx'), 'utf8')).toContain('metadata');
    }
  });
  it('aucune couleur en dur dans les fichiers de l’étape 8', () => {
    for (const f of ['components/Stage8Map.tsx', 'components/DocumentRequirements.tsx', 'app/ou-nous-roulons/page.tsx', 'app/regles-annulation/page.tsx']) {
      expect(readFileSync(path.resolve(__dirname, '..', f), 'utf8')).not.toMatch(/#[0-9a-fA-F]{3,8}\b|\brgba?\(/);
    }
  });
});

describe('carte des corridors : palette cartographique du design system', () => {
  it('utilise les variables --color-map-* et aucune valeur écrite en dur', () => {
    const html = render(<CorridorMap corridors={CORRIDORS} label="Corridors ouverts" />);
    for (const name of ['land', 'boundary', 'route', 'origin', 'label', 'label-stroke', 'route-outline']) expect(html).toContain(`var(--color-map-${name})`);
    expect(html).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
  });
});
