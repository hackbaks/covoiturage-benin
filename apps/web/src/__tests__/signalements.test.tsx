import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Incident } from '@/lib/api-types';
import { descriptionError, initialCategory, MAX_ATTACHMENTS, MIN_DESCRIPTION, shorten } from '@/lib/incident-form';
import { pageExists } from './helpers/page-exists';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import DetailPage from '@/app/app/(connecte)/incidents/[id]/page';
import NewPage from '@/app/app/(connecte)/incidents/nouveau/page';
import ListPage from '@/app/app/(connecte)/incidents/page';
import { IncidentDetail } from '@/components/incidents/IncidentDetail';
import { Incidents } from '@/components/incidents/Incidents';
import { NewIncident } from '@/components/incidents/NewIncident';

const incident = (over: Partial<Incident> = {}): Incident => ({ id: 'i1', category: 'BEHAVIOR', severity: 'MEDIUM', status: 'OPEN', description: 'Le conducteur a pris un autre itinéraire.', createdAt: '2030-01-01T07:00:00.000Z', messages: [], ...over });
const wrap = (el: React.ReactNode, seed: (qc: QueryClient) => void) => {
  const qc = new QueryClient();
  seed(qc);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
};

describe('Mes signalements', () => {
  it('liste les signalements avec statut, catégorie, extrait et lien vers le suivi', () => {
    const long = 'x'.repeat(200);
    const html = wrap(<Incidents />, (qc) => qc.setQueryData(['incidents'], [incident(), incident({ id: 'i2', status: 'RESOLVED', description: long })]));
    for (const s of ['Mes signalements', 'Reçu', 'Résolu', 'href="/app/incidents/i1"', 'href="/app/incidents/i2"', 'Nouveau signalement', 'href="/app/incidents/nouveau"']) expect(html).toContain(s);
    expect(html).toContain(`${'x'.repeat(117)}…`);
  });

  it('sans signalement : état vide', () => {
    expect(wrap(<Incidents />, (qc) => qc.setQueryData(['incidents'], []))).toContain('Tu peux signaler un incident depuis une réservation confirmée.');
  });

  it('chaque lien mène à une page qui existe', () => {
    const html = wrap(<Incidents />, (qc) => qc.setQueryData(['incidents'], [incident()]));
    for (const href of [...html.matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1])) expect(pageExists(href), href).toBe(true);
  });
});

describe('Nouveau signalement', () => {
  const html = wrap(<NewIncident bookingId="b1" tripId="t1" category="FRAUD" />, () => undefined);

  it('prévient du danger immédiat et propose catégories, gravités, description, photos', () => {
    for (const s of ['En cas de danger immédiat', 'Catégorie', 'Gravité', 'Description', 'Pièces jointes (facultatif, 3 au plus)', 'Prendre une photo', 'Choisir une image', 'Envoyer le signalement']) expect(html).toContain(s);
  });

  it('pré-sélectionne la catégorie de l’adresse, « Autre » si elle est inconnue', () => {
    expect(html.match(/aria-checked="true"/g)).toHaveLength(2); // catégorie + gravité moyenne
    expect(initialCategory('FRAUD')).toBe('FRAUD');
    expect(initialCategory('NOPE')).toBe('OTHER');
    expect(initialCategory(undefined)).toBe('OTHER');
  });

  it('exige une description d’au moins 10 caractères', () => {
    expect(MIN_DESCRIPTION).toBe(10);
    expect(MAX_ATTACHMENTS).toBe(3);
    expect(descriptionError('court')).toMatch(/au moins 10 caractères/);
    expect(descriptionError('   123456789   ')).not.toBeNull();
    expect(descriptionError('1234567890')).toBeNull();
    expect(shorten('abc', 5)).toBe('abc');
  });

  it('la page lit les paramètres de l’adresse', async () => {
    expect(await NewPage({ searchParams: Promise.resolve({ bookingId: 'b1', category: 'GPS' }) })).toBeTruthy();
  });
});

describe('Suivi d’un signalement', () => {
  const view = (i: Incident) => wrap(<IncidentDetail id="i1" />, (qc) => qc.setQueryData(['incident', 'i1'], i));

  it('affiche statut, gravité, description et échanges, avec le champ de réponse', () => {
    const html = view(incident({ messages: [{ id: 'm1', authorRole: 'TEAM', body: 'Nous examinons.', createdAt: '2030-01-01T09:00:00.000Z' }, { id: 'm2', authorRole: 'USER', body: 'Merci.', createdAt: '2030-01-01T10:00:00.000Z' }] }));
    for (const s of ['Reçu', 'Gravité : ', 'Comportement', 'Le conducteur a pris un autre itinéraire.', 'Équipe', 'Toi', 'Nous examinons.', 'Merci.', 'Ton message', 'Envoyer']) expect(html).toContain(s);
  });

  it('sans message : le dit', () => expect(view(incident())).toContain('L’équipe te répondra ici.'));

  it('résolu : affiche la résolution et ferme les échanges', () => {
    const html = view(incident({ status: 'RESOLVED', resolution: 'Avertissement envoyé.' }));
    expect(html).toContain('Avertissement envoyé.');
    expect(html).not.toContain('Ton message');
  });

  it('les pages se rendent', async () => {
    expect(ListPage()).toBeTruthy();
    expect(await DetailPage({ params: Promise.resolve({ id: 'i1' }) })).toBeTruthy();
  });
});
