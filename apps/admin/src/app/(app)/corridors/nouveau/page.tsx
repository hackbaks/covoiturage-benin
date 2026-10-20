import Link from 'next/link';
import type { Metadata } from 'next';
import { CorridorForm } from '@/components/Stage8ConfigForms';
import { CountryPicker, LoadError } from '@/components/Stage8ConfigViews';
import { Card, PageHeader, one } from '@/components/ui';
import { api } from '@/lib/api';
import { CFG, type CityRow } from '@/lib/stage8-config-api';
import { loadCountries, pickCountry } from '@/lib/stage8-config-server';
import { createCorridor } from '../actions';

export const metadata: Metadata = { title: 'Ajouter un corridor' };

/** A5 — créer un corridor : deux villes, plafond de prix facultatif. */
export default async function NewCorridor({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const countries = await loadCountries();
  if (!countries.ok || !countries.data) return <LoadError message={countries.error ?? 'Pays indisponibles.'} />;
  const country = pickCountry(countries.data, one(sp.pays));
  if (!country) return <><PageHeader title="Ajouter un corridor" /><p className="empty">Aucun pays : ajoutez-en un d’abord.</p></>;
  const cities = await api<CityRow[]>(CFG.cities(country.id));

  return (
    <>
      <PageHeader title="Ajouter un corridor" subtitle={`Pays : ${country.name}`}>
        <Link className="btn" href="/corridors" prefetch={false}>← Retour aux corridors</Link>
      </PageHeader>
      <CountryPicker countries={countries.data} current={country.id} path="/corridors/nouveau" />
      <Card>
        {!cities.ok || !cities.data ? <LoadError message={cities.error ?? 'Villes indisponibles.'} /> :
          cities.data.length < 2 ? <p className="empty">Ajoutez d’abord au moins deux villes à ce pays (<Link href={`/pays/villes?pays=${country.id}`} prefetch={false}>villes</Link>).</p> :
          <CorridorForm cities={cities.data} action={createCorridor} countryId={country.id} />}
      </Card>
    </>
  );
}
