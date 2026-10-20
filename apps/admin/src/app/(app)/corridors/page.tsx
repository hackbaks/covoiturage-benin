import Link from 'next/link';
import type { Metadata } from 'next';
import { CorridorTable, LoadError } from '@/components/Stage8ConfigViews';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, PageHeader, one, oneOf } from '@/components/ui';
import { isUuid } from '@/lib/file-proxy';
import { filterCorridors } from '@/lib/stage8-config-logic';
import { loadCorridors, loadCountries } from '@/lib/stage8-config-server';

export const metadata: Metadata = { title: 'Corridors' };

/** A4 — corridors, filtrables par pays et par statut. */
export default async function CorridorsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const pays = one(sp.pays);
  const statut = oneOf(sp.statut, ['ACTIVE', 'INACTIVE'] as const);
  const countries = await loadCountries();
  if (!countries.ok || !countries.data) return <LoadError message={countries.error ?? 'Pays indisponibles.'} />;
  const selected = isUuid(pays) ? countries.data.filter((c) => c.id === pays) : countries.data;
  const { rows, error } = await loadCorridors(selected);
  const names = Object.fromEntries(countries.data.map((c) => [c.id, c.name]));

  return (
    <>
      <PageHeader title="Corridors" subtitle="Axes de départ → arrivée ouverts aux trajets">
        <Link className="btn primary" href={`/corridors/nouveau${isUuid(pays) ? `?pays=${pays}` : ''}`} prefetch={false}>Ajouter un corridor</Link>
      </PageHeader>
      <form method="get" className="row card">
        <label>
          Pays
          <select name="pays" defaultValue={isUuid(pays) ? pays : ''}>
            <option value="">Tous les pays</option>
            {countries.data.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <label>
          Statut
          <select name="statut" defaultValue={statut ?? ''}>
            <option value="">Tous</option>
            <option value="ACTIVE">Ouvert</option>
            <option value="INACTIVE">Fermé</option>
          </select>
        </label>
        <SubmitButton variant="primary" pendingText="Filtre…">Filtrer</SubmitButton>
        <Link className="btn" href="/corridors" prefetch={false}>Réinitialiser</Link>
      </form>
      {error && <LoadError message={error} />}
      <Card><CorridorTable rows={filterCorridors(rows, statut)} countryNames={names} /></Card>
    </>
  );
}
