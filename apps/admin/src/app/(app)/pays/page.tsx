import Link from 'next/link';
import type { Metadata } from 'next';
import { CountryTable, LoadError } from '@/components/Stage8ConfigViews';
import { Card, PageHeader } from '@/components/ui';
import { loadCountries } from '@/lib/stage8-config-server';

export const metadata: Metadata = { title: 'Pays' };

/** A1 — liste des pays (super-administrateur). */
export default async function CountriesPage() {
  const r = await loadCountries();
  return (
    <>
      <PageHeader title="Pays" subtitle="Pays ouverts ou fermés à la publication et à la réservation">
        <div className="row">
          <Link className="btn" href="/pays/villes" prefetch={false}>Villes</Link>
          <Link className="btn primary" href="/pays/nouveau" prefetch={false}>Ajouter un pays</Link>
        </div>
      </PageHeader>
      <Card>{r.ok && r.data ? <CountryTable countries={r.data} /> : <LoadError message={r.error ?? 'Liste indisponible.'} />}</Card>
    </>
  );
}
