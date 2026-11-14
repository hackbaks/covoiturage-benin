import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { CommissionConfig } from '@/lib/api-types';
import { formatXof } from '@/lib/format';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { FarePreview } from '@/components/trips/FarePreview';
import { PreferencesEditor } from '@/components/trips/PreferencesEditor';
import { TripForm } from '@/components/trips/TripForm';

const wrap = (el: React.ReactElement, config?: CommissionConfig) => {
  const qc = new QueryClient();
  if (config) qc.setQueryData(['commission-config'], config);
  return renderToStaticMarkup(<QueryClientProvider client={qc}>{el}</QueryClientProvider>);
};
const vehicles = [{ id: 'v1', brand: 'Toyota', model: 'Yaris', seats: 3 }, { id: 'v2', brand: 'Kia', model: 'Rio', seats: 4 }];
const form = (props: Partial<React.ComponentProps<typeof TripForm>> = {}) =>
  wrap(<TripForm mode="create" vehicles={vehicles} error={null} busy={false} onSubmit={() => undefined} {...props} />);

describe('Aperçu du prix (textes du mobile)', () => {
  it('invite à saisir un prix, et signale un montant invalide', () => {
    expect(wrap(<FarePreview fare="" />)).toContain('Saisis un prix pour voir ce que paiera le passager et ce que tu recevras.');
    expect(wrap(<FarePreview fare="12,5" />)).toContain('Saisis un montant entier en FCFA.');
  });

  it('commission par défaut de 10 % à la charge du conducteur : le passager paie le prix, le conducteur reçoit le net', () => {
    const html = wrap(<FarePreview fare="1500" />);
    for (const s of ['Prix par passager', 'Commission (', 'à la charge du conducteur', 'Le passager paie', 'Tu reçois']) expect(html).toContain(s);
    expect(html).toContain(formatXof(1350)); // 1500 − 10 %
  });

  it('utilise la commission lue côté serveur', () => {
    const html = wrap(<FarePreview fare="1000" />, { commission: { mode: 'FIXED', value: 200, chargedTo: 'PASSENGER' } } as CommissionConfig);
    expect(html).toContain('à la charge du passager');
    expect(html).toContain(formatXof(1200)); // le passager paie 1 000 + 200
  });

  it('un prix de 0 est un vrai prix (trajet gratuit), pas un champ vide', () => {
    expect(wrap(<FarePreview fare="0" />)).not.toContain('Saisis un prix');
  });
});

describe('Préférences', () => {
  it('propose trois interrupteurs et trois choix, rien de sélectionné par défaut', () => {
    const html = renderToStaticMarkup(<PreferencesEditor value={{}} onChange={() => undefined} />);
    for (const s of ['Fumeurs acceptés', 'Animaux acceptés', 'Climatisation', 'Musique', 'Bagages', 'Ambiance', 'Pas de musique', 'Gros bagages', 'Discussion bienvenue']) expect(html).toContain(s);
    expect(html).not.toContain('aria-checked="true"');
  });

  it('reflète les préférences déjà choisies', () => {
    const html = renderToStaticMarkup(<PreferencesEditor value={{ smoking: true, music: 'LOW', luggage: 'SMALL' }} onChange={() => undefined} />);
    expect(html.match(/aria-checked="true"/g)).toHaveLength(3);
  });
});

describe('Formulaire de création', () => {
  it('propose lieux, étapes, trajet régulier, date, véhicule, places, détour, prix, préférences et déclaration', () => {
    const html = form();
    for (const s of ['>Départ</label>', 'Choisis plutôt un lieu public qu’une adresse de domicile.', '>Destination</label>', 'Étapes (facultatif)', 'Ajouter une étape', 'Trajet régulier (chaque semaine)', 'Véhicule', 'Toyota Yaris', 'Kia Rio', 'Places proposées', 'Détour accepté', '10 min', 'Prix par passager (FCFA)', 'sans minimum ni maximum', 'Aperçu du prix', 'Précisions (facultatif)', 'Préférences (facultatif)', 'Je fais déjà ce trajet, que des passagers viennent ou non.', 'Publier le trajet', 'Enregistrer en brouillon']) expect(html).toContain(s);
  });

  it('un seul véhicule : pas de choix de véhicule', () => {
    expect(form({ vehicles: [vehicles[0]] })).not.toContain('Kia Rio');
  });

  it('les places proposées sont limitées à celles du véhicule', () => {
    const one = form({ vehicles: [{ id: 'v1', brand: 'Toyota', model: 'Yaris', seats: 2 }] });
    const block = one.slice(one.indexOf('Places proposées'), one.indexOf('Détour accepté'));
    expect(block.match(/role="radio"/g)).toHaveLength(2);
  });

  it('affiche l’erreur reçue', () => {
    expect(form({ error: 'Prix invalide' })).toContain('Prix invalide');
  });
});

describe('Formulaire de modification', () => {
  const edit = (initial = {}) => form({ mode: 'edit', initial: { fare: '2000', notes: 'Rendez-vous à la station', seats: 2, detour: 15, ...initial } });

  it('ne permet pas de changer l’itinéraire, le véhicule ni de créer un trajet régulier', () => {
    const html = edit();
    for (const s of ['>Départ</label>', 'Étapes (facultatif)', 'Trajet régulier', 'Je fais déjà ce trajet', 'Enregistrer en brouillon']) expect(html).not.toContain(s);
    expect(html).toContain('Enregistrer les modifications');
  });

  it('reprend les valeurs du trajet', () => {
    const html = edit();
    expect(html).toContain('value="2000"');
    expect(html).toContain('Rendez-vous à la station');
  });
});
