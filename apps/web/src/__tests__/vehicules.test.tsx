import { existsSync } from 'node:fs';
import path from 'node:path';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { Vehicle } from '@/lib/api-types';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }) }));
vi.mock('next/link', () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import NewPage from '@/app/app/(connecte)/conduire/vehicules/nouveau/page';
import ListPage from '@/app/app/(connecte)/conduire/vehicules/page';
import { VehicleNew } from '@/components/driver/VehicleNew';
import { VehiclesList } from '@/components/driver/VehiclesList';

const v = (over: Partial<Vehicle> = {}): Vehicle => ({ id: 'v1', plate: 'AB 1234', brand: 'Toyota', model: 'Yaris', color: 'Blanc', seats: 3, verification: 'PENDING', active: true, ...over });
const list = (items?: Vehicle[]) => {
  const qc = new QueryClient();
  if (items) qc.setQueryData(['vehicles'], items);
  return renderToStaticMarkup(<QueryClientProvider client={qc}><VehiclesList /></QueryClientProvider>);
};

describe('Création d’un véhicule', () => {
  it('propose les champs du mobile avec exemples et l’enregistrement', () => {
    const html = renderToStaticMarkup(<QueryClientProvider client={new QueryClient()}><VehicleNew /></QueryClientProvider>);
    for (const s of ['Plaque d’immatriculation', 'Marque', 'Modèle', 'Couleur', 'placeholder="Toyota"', 'Places passagers (sans le conducteur)', 'Enregistrer le véhicule']) expect(html).toContain(s);
    expect(html).not.toContain('readOnly'); // plaque modifiable à la création
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1); // 3 places par défaut
    expect(html).toMatch(/aria-checked="true"[^>]*>3</);
  });
});

describe('Mes véhicules', () => {
  it('liste les véhicules avec statut, plaque, places et lien vers le détail', () => {
    const html = list([v(), v({ id: 'v2', plate: 'CD 5678', brand: 'Kia', model: 'Rio', verification: 'VERIFIED', active: false })]);
    for (const s of ['Mes véhicules', 'En attente de vérification', 'Véhicule vérifié', 'Désactivé', 'Toyota Yaris · Blanc', 'AB 1234 · 3 place(s) passagers', 'href="/app/conduire/vehicule/v1"', 'href="/app/conduire/vehicule/v2"', 'Ajouter un véhicule']) expect(html).toContain(s);
  });

  it('sans véhicule : invite à en ajouter', () => {
    const html = list([]);
    expect(html).toContain('Aucun véhicule');
    expect(html).toContain('Ajoute ton véhicule avec des photos pour proposer des trajets.');
    expect(html).toContain('href="/app/conduire/vehicules/nouveau"');
  });

  it('chaque lien mène à une page qui existe', () => {
    const dir = path.resolve(__dirname, '../app/app/(connecte)');
    for (const href of [...list([v()]).matchAll(/href="(\/app[^"]*)"/g)].map((m) => m[1])) {
      const parts = href.replace('/app/', '').split('/');
      expect(existsSync(path.join(dir, ...parts, 'page.tsx')) || existsSync(path.join(dir, ...parts.slice(0, -1), '[id]', 'page.tsx')), href).toBe(true);
    }
  });

  it('les pages se rendent', () => {
    expect(ListPage()).toBeTruthy();
    expect(NewPage()).toBeTruthy();
  });
});
