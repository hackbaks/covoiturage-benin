import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DriverProfile, LegalText, Me } from '@/lib/api-types';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import DriverApplyPage from '@/app/app/(connecte)/conduire/candidature/page';
import { DriverApply } from '@/components/driver/DriverApply';
import { fetchDriver } from '@/lib/queries';
import { OPTIONAL_DOCUMENTS, REQUIRED_DOCUMENTS } from '@/lib/driver';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
afterEach(() => vi.unstubAllGlobals());

describe('Profil conducteur : absent n’est pas une erreur', () => {
  it('404 et 403 donnent « pas de candidature » (comme le mobile)', async () => {
    for (const status of [404, 403]) {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(status, { message: 'x' })));
      expect(await fetchDriver()).toBeNull();
    }
  });

  it('les autres erreurs restent des erreurs', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(500, {})));
    await expect(fetchDriver()).rejects.toMatchObject({ status: 500 });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('x')));
    await expect(fetchDriver()).rejects.toMatchObject({ status: 0 });
  });

  it('un dossier existant est renvoyé tel quel', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(200, { userId: 'u1', verificationStatus: 'UNDER_REVIEW' })));
    expect(await fetchDriver()).toMatchObject({ verificationStatus: 'UNDER_REVIEW' });
  });
});

const me = (driverUpToDate: boolean): Me => ({ id: 'u1', phone: '+2290197000000', firstName: 'Awa', lastName: null, district: null, photoKey: null, consentAt: '2026-11-01T00:00:00Z', createdAt: '2026-11-01T00:00:00Z', legal: { documents: [], memberUpToDate: true, driverUpToDate } });
const charter = (over: Partial<LegalText> = {}): LegalText => ({ document: 'DRIVER_CHARTER', title: 'Charte du conducteur', version: 'v1', paragraphs: ['Je fixe mon prix.', '- Je respecte le code de la route.'], validated: false, ...over });
const profile = (over: Partial<DriverProfile> = {}): DriverProfile => ({ userId: 'u1', verificationStatus: 'SUBMITTED', rejectionReason: null, suspended: false, documents: [], vehicles: [], eligibility: { eligible: false, reasons: ['Pièce d’identité manquante'] }, ...over });
const render = (d: DriverProfile | null, opts: { user?: Me; charter?: LegalText[] } = {}) => {
  const qc = new QueryClient();
  qc.setQueryData(['driver'], d);
  qc.setQueryData(['me'], opts.user ?? me(false));
  qc.setQueryData(['legal-texts'], opts.charter ?? [charter()]);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><DriverApply /></QueryClientProvider>);
};

describe('Devenir conducteur (sans dossier)', () => {
  it('présente le principe et la charte provisoire à accepter, « Commencer » désactivé tant qu’elle n’est pas acceptée', () => {
    const html = render(null);
    for (const s of ['Devenir conducteur', 'Ce n’est pas un service de taxi.', 'Nous vérifions ta pièce d’identité', 'Charte du conducteur', 'Version provisoire, en cours de relecture par un juriste.', 'J’ai lu et j’accepte la charte du conducteur.', 'Je fixe mon prix.']) expect(html).toContain(s);
    expect(html).toContain('•'); // puce
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Commencer/);
  });

  it('charte déjà acceptée : pas de nouvelle acceptation', () => {
    const html = render(null, { user: me(true) });
    expect(html).not.toContain('J’ai lu et j’accepte la charte');
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Commencer/);
  });

  it('signale une charte qui évoque encore une participation plafonnée', () => {
    expect(render(null, { charter: [charter({ paragraphs: ['Le plafond de participation est de 500 FCFA.'] })] })).toContain('À actualiser');
  });

  it('une charte validée n’affiche pas la bannière provisoire', () => {
    expect(render(null, { charter: [charter({ validated: true })] })).not.toContain('Version provisoire');
  });
});

describe('Mon dossier', () => {
  it('liste les pièces obligatoires et facultatives avec leur statut, et les raisons d’inéligibilité', () => {
    const html = render(profile());
    for (const s of ['Mon dossier', 'Pièces obligatoires', 'Pièce d&#x27;identité', 'Permis de conduire', 'Autres pièces (facultatif)', 'Carte grise', 'Assurance', 'Manquant', 'Pièce d’identité manquante', 'Les documents sont stockés de façon privée']) expect(html).toContain(s);
    expect(html.match(/type="file"/g)).toHaveLength((REQUIRED_DOCUMENTS.length + OPTIONAL_DOCUMENTS.length) * 2); // photo + fichier par pièce
  });

  it('une pièce déposée affiche son statut, son expiration et la note de l’équipe', () => {
    const html = render(profile({ documents: [{ id: 'd1', type: 'ID_CARD', status: 'TO_COMPLETE', expiresAt: '2027-12-31T22:59:00.000Z', reviewNote: 'Photo floue', createdAt: '2026-11-01T00:00:00Z' }] }));
    expect(html).toContain('Photo floue');
    expect(html).toContain('Expire le');
    expect(html).toContain('Remplacer par un fichier');
  });

  it('dossier validé : message de réussite ; refus : motif affiché', () => {
    expect(render(profile({ verificationStatus: 'VERIFIED', eligibility: { eligible: true, reasons: [] } }))).toContain('Ton dossier est validé : tu peux proposer des trajets.');
    expect(render(profile({ verificationStatus: 'REJECTED', rejectionReason: 'Permis expiré' }))).toContain('Permis expiré');
  });

  it('liste les véhicules du dossier', () => {
    const html = render(profile({ vehicles: [{ id: 'v1', plate: 'AB 1234', brand: 'Toyota', model: 'Yaris', color: 'Blanc', seats: 3 }] }));
    expect(html).toContain('Toyota Yaris · Blanc');
    expect(html).toContain('AB 1234 · 3 place(s) passagers');
  });

  it('propose d’ajouter un véhicule', () => {
    expect(render(profile())).toContain('href="/app/conduire/vehicules/nouveau"');
  });

  it('la page se rend', () => {
    expect(DriverApplyPage()).toBeTruthy();
  });
});
