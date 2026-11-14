import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { VehicleDetail as VehicleDetailData, VehicleVerificationInfo } from '@/lib/api-types';

vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import VehiclePage from '@/app/app/(connecte)/conduire/vehicule/[id]/page';
import { VehicleFields } from '@/components/driver/VehicleFields';
import { MAX_PHOTOS, VehicleDetail } from '@/components/driver/VehicleDetail';

const vehicle = (over: Partial<VehicleDetailData> = {}): VehicleDetailData => ({ id: 'v1', plate: 'AB 1234', brand: 'Toyota', model: 'Yaris', color: 'Blanc', seats: 3, verified: false, verification: 'PENDING', photos: [], ...over });
const info = (over: Partial<VehicleVerificationInfo> = {}): VehicleVerificationInfo => ({ verification: 'PENDING', verified: false, rejectionReason: null, verifiedAt: null, photoCount: 0, documents: [], ...over });
const render = (v: VehicleDetailData, i?: VehicleVerificationInfo) => {
  const qc = new QueryClient();
  qc.setQueryData(['vehicle', v.id], v);
  if (i) qc.setQueryData(['vehicle-verification', v.id], i);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><VehicleDetail id={v.id} /></QueryClientProvider>);
};
const photos = (n: number) => Array.from({ length: n }, (_, k) => ({ id: `p${k}`, position: k, url: `https://stockage.exemple/p${k}.jpg` }));

describe('Champs d’un véhicule', () => {
  const html = (locked?: boolean, placeholders?: boolean) => renderToStaticMarkup(<VehicleFields values={{ plate: 'AB 1234', brand: 'Toyota', model: 'Yaris', color: 'Blanc', seats: 3 }} onChange={() => undefined} plateLocked={locked} placeholders={placeholders} />);

  it('propose plaque, marque, modèle, couleur et 1 à 6 places (textes du mobile)', () => {
    const h = html();
    for (const s of ['Plaque d’immatriculation', 'Marque', 'Modèle', 'Couleur', 'Places passagers (sans le conducteur)']) expect(h).toContain(s);
    expect(h.match(/role="radio"/g)).toHaveLength(6);
    expect(h).not.toContain('readOnly');
  });

  it('plaque figée avec explication pour un véhicule vérifié', () => {
    const h = html(true);
    expect(h).toContain('readOnly');
    expect(h).toContain('La plaque d’un véhicule vérifié ne peut plus être modifiée');
  });

  it('exemples de saisie seulement à la création', () => {
    expect(html(false, true)).toContain('placeholder="Corolla"');
    expect(html(false, false)).not.toContain('placeholder=');
  });
});

describe('Détail d’un véhicule', () => {
  it('sans photo : invite à en ajouter, compteur 0/5, deux façons de le faire', () => {
    const h = render(vehicle(), info());
    for (const s of ['Toyota Yaris', 'En attente de vérification', 'Photos (0/5)', 'Ajoute au moins une photo pour faciliter la vérification.', 'Prendre une photo', 'Choisir une image', 'Informations']) expect(h).toContain(s);
  });

  it('avec photos : chacune est décrite et peut être retirée', () => {
    const h = render(vehicle({ photos: photos(2) }), info({ photoCount: 2 }));
    expect(h).toContain('Photos (2/5)');
    expect(h).toContain('alt="Photo 2 du véhicule"');
    expect(h).toContain('aria-label="Retirer la photo 1"');
    expect(h).not.toContain('Ajoute au moins une photo');
  });

  it(`au plus ${MAX_PHOTOS} photos : plus de bouton d’ajout`, () => {
    const h = render(vehicle({ photos: photos(MAX_PHOTOS) }), info({ photoCount: MAX_PHOTOS }));
    expect(h).toContain('Photos (5/5)');
    expect(h).not.toContain('Prendre une photo');
  });

  it('véhicule vérifié : plaque figée ; refusé : motif affiché', () => {
    const verified = render(vehicle({ verified: true, verification: 'VERIFIED' }), info({ verified: true }));
    expect(verified).toContain('Véhicule vérifié');
    expect(verified).toContain('La plaque d’un véhicule vérifié ne peut plus être modifiée');
    expect(render(vehicle({ verification: 'REJECTED', rejectionReason: 'Plaque illisible' }), info())).toContain('Plaque illisible');
  });

  it('transmet l’identifiant de la page', async () => {
    const ui = (await VehiclePage({ params: Promise.resolve({ id: 'v9' }) })) as React.ReactElement<{ id: string }>;
    expect(ui.props.id).toBe('v9');
  });
});
