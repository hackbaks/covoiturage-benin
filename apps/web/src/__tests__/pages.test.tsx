import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import HowItWorksPage from '@/app/comment-ca-marche/page';
import BecomeDriverPage from '@/app/devenir-conducteur/page';
import CharterPage from '@/app/charte/page';
import ContactPage from '@/app/contact/page';
import DownloadPage from '@/app/telecharger/page';
import HelpPage from '@/app/aide/page';
import HomePage from '@/app/page';
import MaintenancePage from '@/app/maintenance/page';
import NotFound from '@/app/not-found';
import PrivacyPage from '@/app/confidentialite/page';
import SearchPage from '@/app/recherche/page';
import SecurityPage from '@/app/securite/page';
import TermsPage from '@/app/conditions/page';
import TripDetailPage from '@/app/trajets/[id]/page';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { DEMO_LABEL, DEMO_TRIPS, filterDemoTrips } from '@/data/demo-trips';
import { LEGAL_TEXTS } from '@/data/legal';
import { LEGAL_NAV, MAIN_NAV } from '@/lib/site';

const render = (el: ReactElement) => renderToStaticMarkup(el);
const none = Promise.resolve({});

// Les pages de l'étape 8 lisent l'API publique : on la simule (service injoignable) pour garder ces tests hors réseau.
beforeAll(() => {
  vi.stubGlobal('fetch', async () => {
    throw new Error('hors ligne');
  });
});
afterAll(() => vi.unstubAllGlobals());

const pages: Array<[string, () => Promise<ReactElement> | ReactElement]> = [
  ['/', () => HomePage()],
  ['/recherche', () => SearchPage({ searchParams: none })],
  ['/trajets/demo-1', () => TripDetailPage({ params: Promise.resolve({ id: 'demo-1' }) })],
  ['/comment-ca-marche', () => HowItWorksPage()],
  ['/devenir-conducteur', () => BecomeDriverPage()],
  ['/securite', () => SecurityPage()],
  ['/aide', () => HelpPage({ searchParams: none })],
  ['/conditions', () => TermsPage()],
  ['/confidentialite', () => PrivacyPage()],
  ['/charte', () => CharterPage()],
  ['/telecharger', () => DownloadPage()],
  ['/contact', () => ContactPage()],
  ['/maintenance', () => MaintenancePage()],
  ['404', () => NotFound()],
];

describe('pages du site public', () => {
  for (const [route, build] of pages) {
    it(`${route} : un seul H1, aucun style de couleur en ligne`, async () => {
      const html = render(await build());
      expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
      expect(html).not.toMatch(/style="[^"]*(#[0-9a-f]{3,8}|rgb)/i);
    });
  }

  it('l’en-tête et le pied de page ne contiennent aucun H1', () => {
    expect(render(<Header />)).not.toContain('<h1');
    expect(render(<Footer />)).not.toContain('<h1');
  });

  it('l’accueil porte le titre affirmatif, le formulaire de recherche et la mention du pilote', async () => {
    const html = render(await HomePage());
    expect(html).toContain('Partagez le trajet que vous faites déjà.');
    expect(html).toContain('Pilote : Porto-Novo ↔ Cotonou');
    for (const label of ['Départ', 'Destination', 'Date', 'Places']) expect(html).toContain(`>${label}</label>`);
    expect(html).toContain('action="/recherche"');
  });

  it('le modèle de prix est celui de FEATURES.md : prix libre, commission affichée, Mobile Money', async () => {
    const html = render(await HomePage());
    expect(html).toContain('Le conducteur fixe son prix ; la commission de la plateforme est affichée avant la réservation ; le paiement est sécurisé par Mobile Money.');
    for (const [, build] of pages) {
      const page = render(await build());
      expect(page.toLowerCase()).not.toContain('plafonn');
    }
  });

  it('les sections éditoriales de W01, W04, W05 et W06 utilisent Reveal ; les autres pages non', async () => {
    for (const route of ['/', '/comment-ca-marche', '/devenir-conducteur', '/securite']) {
      const build = pages.find(([r]) => r === route)![1];
      expect(render(await build())).toContain('ds-reveal');
    }
    for (const [route, build] of pages) {
      if (['/', '/comment-ca-marche', '/devenir-conducteur', '/securite'].includes(route)) continue;
      expect(render(await build()), route).not.toContain('ds-reveal');
    }
  });

  it('les données fictives sont étiquetées « Données de démonstration »', async () => {
    for (const route of ['/', '/recherche', '/trajets/demo-1']) {
      const build = pages.find(([r]) => r === route)![1];
      expect(render(await build())).toContain(DEMO_LABEL);
    }
  });

  it('les trois textes légaux portent le bandeau « Version provisoire » et leur version', async () => {
    for (const build of [TermsPage, PrivacyPage, CharterPage]) {
      const html = render(build());
      expect(html).toContain('Version provisoire');
      expect(html).toContain('1.0-projet');
    }
    expect(Object.keys(LEGAL_TEXTS)).toHaveLength(3);
  });

  it('la recherche filtre les trajets de démonstration', async () => {
    const html = render(await SearchPage({ searchParams: Promise.resolve({ from: 'cotonou', maxPrice: '1200' }) }));
    expect(html).toContain('Cotonou → Porto-Novo');
    expect(html).not.toContain('Porto-Novo → Cotonou');
    const empty = render(await SearchPage({ searchParams: Promise.resolve({ from: 'Parakou' }) }));
    expect(empty).toContain('Aucun résultat');
  });

  it('un trajet inconnu déclenche la page 404 de Next', async () => {
    await expect(TripDetailPage({ params: Promise.resolve({ id: 'inexistant' }) })).rejects.toThrow();
  });

  it('le détail d’un trajet propose de réserver dans l’application', async () => {
    const html = render(await TripDetailPage({ params: Promise.resolve({ id: 'demo-1' }) }));
    expect(html).toContain('Réserver dans l’application');
    expect(html).toContain('Commission de la plateforme');
  });

  it('les champs de formulaire ont un libellé visible', async () => {
    for (const route of ['/', '/recherche', '/aide', '/contact']) {
      const build = pages.find(([r]) => r === route)![1];
      const html = render(await build());
      const fields = [...html.matchAll(/<(?:input|select|textarea)\b[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
      expect(fields.length, route).toBeGreaterThan(0);
      for (const id of fields) expect(html, `${route} #${id}`).toContain(`for="${id}"`);
    }
  });
});

describe('navigation', () => {
  it('l’en-tête relie les pages principales et le bouton de téléchargement', () => {
    const html = render(<Header />);
    for (const item of MAIN_NAV) expect(html).toContain(`href="${item.href}"`);
    expect(html).toContain('href="/telecharger"');
    expect(html).toContain('Télécharger l&#x27;application');
  });

  it('le pied de page relie les textes légaux, le contact et la mention pilote', () => {
    const html = render(<Footer />);
    for (const item of LEGAL_NAV) expect(html).toContain(`href="${item.href}"`);
    expect(html).toContain('href="/contact"');
    expect(html).toContain('Version pilote');
  });

  it('chaque lien interne de navigation correspond à une page existante', () => {
    const app = path.resolve(__dirname, '../app');
    const known = new Set(['/', '/telecharger', '/contact', '/recherche', ...MAIN_NAV.map((n) => n.href), ...LEGAL_NAV.map((n) => n.href)]);
    for (const href of known) {
      const dir = path.join(app, href === '/' ? '' : href);
      expect(statSync(path.join(dir, 'page.tsx')).isFile(), href).toBe(true);
    }
  });
});

describe('données de démonstration', () => {
  it('chaque trajet a un prix, des places et un identifiant unique', () => {
    expect(new Set(DEMO_TRIPS.map((t) => t.id)).size).toBe(DEMO_TRIPS.length);
    for (const t of DEMO_TRIPS) {
      expect(t.price).toBeGreaterThan(0);
      expect(t.seats).toBeGreaterThan(0);
    }
  });

  it('le tri par prix est croissant et ne modifie pas la liste d’origine', () => {
    const before = DEMO_TRIPS.map((t) => t.id).join();
    const sorted = filterDemoTrips({ sort: 'price' });
    expect(sorted.map((t) => t.price)).toEqual([...sorted.map((t) => t.price)].sort((a, b) => a - b));
    expect(DEMO_TRIPS.map((t) => t.id).join()).toBe(before);
  });
});

describe('design system dans apps/web', () => {
  const srcDir = path.resolve(__dirname, '..');
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((n) => {
      const f = path.join(dir, n);
      if (statSync(f).isDirectory()) return n === '__tests__' ? [] : files(f);
      return /\.(tsx?|css)$/.test(n) ? [f] : [];
    });

  it('aucune couleur hexadécimale ni rgb() dans le code du site', () => {
    const offenders = files(srcDir).filter((f) => /(['"`]|:\s*|\(\s*|,\s*)#[0-9a-fA-F]{3,8}\b(?!\s*\{)|\brgba?\(/.test(readFileSync(f, 'utf8')));
    expect(offenders).toEqual([]);
  });

  it('le layout charge polices, variables et révélation du design system', () => {
    const layout = readFileSync(path.join(srcDir, 'app/layout.tsx'), 'utf8');
    for (const s of ['@fontsource-variable/geist', '@fontsource-variable/jetbrains-mono', '@covoiturage/design-system/theme.css', '@covoiturage/design-system/web/reveal.css']) {
      expect(layout).toContain(s);
    }
  });
});
