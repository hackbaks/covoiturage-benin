import type { Metadata } from 'next';
import { DocumentRequirementsEditor } from '@/components/Stage8ConfigForms';
import { CountryPicker, LoadError } from '@/components/Stage8ConfigViews';
import { Card, PageHeader, one } from '@/components/ui';
import { api } from '@/lib/api';
import { CFG, type CountrySettingRow, type DocumentRequirements } from '@/lib/stage8-config-api';
import { loadCountries, pickCountry } from '@/lib/stage8-config-server';
import { previewDocuments, publishDocuments } from './actions';

export const metadata: Metadata = { title: 'Pièces exigées' };

/** A7 — pièces exigées d’un pays (super-administrateur). */
export default async function RequiredDocumentsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const countries = await loadCountries();
  if (!countries.ok || !countries.data) return <LoadError message={countries.error ?? 'Pays indisponibles.'} />;
  const country = pickCountry(countries.data, one(sp.pays));
  if (!country) return <><PageHeader title="Pièces exigées" /><p className="empty">Aucun pays : ajoutez-en un d’abord.</p></>;

  // Politique en vigueur : route publique (contrat M3) ; à défaut, le réglage propre au pays s'il existe.
  const [effective, stored] = await Promise.all([api<DocumentRequirements>(CFG.documentRequirements(country.id)), api<CountrySettingRow[]>(CFG.countrySettings(country.id))]);
  const own = stored.data?.find((s) => s.key === 'drivers.documents')?.value as DocumentRequirements | undefined;
  const current = effective.ok && effective.data ? effective.data : own ?? null;

  return (
    <>
      <PageHeader title="Pièces exigées" subtitle={`Pays : ${country.name}${current ? ` · politique en vigueur : version ${current.version}` : ''}`} />
      <CountryPicker countries={countries.data} current={country.id} path="/pieces-exigees" />
      {!current && <p className="notice" role="note">La politique en vigueur n’a pas pu être lue (aucun réglage propre à ce pays et route publique indisponible) : cochez toutes les pièces à exiger avant de publier.</p>}
      {!stored.ok && <LoadError message={stored.error ?? 'Réglages indisponibles.'} />}
      <Card title="Pièces obligatoires">
        <DocumentRequirementsEditor key={country.id} current={current} action={publishDocuments} countryId={country.id} preview={previewDocuments} />
      </Card>
    </>
  );
}
