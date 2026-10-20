import type { Metadata } from 'next';
import { CityTable, CountryPicker, LoadError } from '@/components/Stage8ConfigViews';
import { SubmitButton } from '@/components/SubmitButton';
import { Card, Field, PageHeader, one } from '@/components/ui';
import { api } from '@/lib/api';
import { CFG, type CityRow } from '@/lib/stage8-config-api';
import { loadCountries, pickCountry } from '@/lib/stage8-config-server';
import { createCity, setCityStatus } from '../actions';

export const metadata: Metadata = { title: 'Villes' };

/** A3 — villes d’un pays : statut ouvert/fermé (motivé) et ajout en ligne. */
export default async function CitiesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const countries = await loadCountries();
  if (!countries.ok || !countries.data) return <LoadError message={countries.error ?? 'Pays indisponibles.'} />;
  const country = pickCountry(countries.data, one(sp.pays));
  if (!country) return <><PageHeader title="Villes" /><p className="empty">Aucun pays : ajoutez-en un d’abord.</p></>;
  const cities = await api<CityRow[]>(CFG.cities(country.id));

  return (
    <>
      <PageHeader title="Villes" subtitle={`Villes de ${country.name}`} />
      <CountryPicker countries={countries.data} current={country.id} path="/pays/villes" />
      <Card title="Ajouter une ville">
        <form action={createCity} className="row">
          <input type="hidden" name="countryId" value={country.id} />
          <Field label="Nom"><input name="name" required maxLength={80} /></Field>
          <Field label="Latitude"><input name="latitude" required inputMode="decimal" pattern="-?[0-9]+([.,][0-9]+)?" placeholder="6.3703" /></Field>
          <Field label="Longitude"><input name="longitude" required inputMode="decimal" pattern="-?[0-9]+([.,][0-9]+)?" placeholder="2.3912" /></Field>
          <SubmitButton variant="primary">Ajouter</SubmitButton>
        </form>
      </Card>
      <Card>{cities.ok && cities.data ? <CityTable cities={cities.data} setStatus={setCityStatus} /> : <LoadError message={cities.error ?? 'Villes indisponibles.'} />}</Card>
    </>
  );
}
