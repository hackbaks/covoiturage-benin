import Link from 'next/link';
import type { Metadata } from 'next';
import { CommissionHistory, CountryPicker, LoadError, VERSION_TABS } from '@/components/Stage8ConfigViews';
import { SectionTabs, FINANCE_TABS } from '@/components/SectionTabs';
import { Card, PageHeader, one } from '@/components/ui';
import { api } from '@/lib/api';
import { isUuid } from '@/lib/file-proxy';
import { CFG, type CommissionVersion, type CountryRow } from '@/lib/stage8-config-api';

export const metadata: Metadata = { title: 'Commission : historique' };

/** A8 — historique en lecture seule des versions de la commission (aucune modification ni suppression possible). */
export default async function CommissionVersions({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const pays = one(sp.pays);
  const countryId = isUuid(pays) ? pays : undefined;
  const [versions, countries] = await Promise.all([
    api<CommissionVersion[]>(CFG.commissionVersions, { query: { countryId } }),
    api<CountryRow[]>(CFG.countries),
  ]);

  return (
    <>
      <PageHeader title="Commission : historique des versions" subtitle="Chaque modification crée une nouvelle version ; les réservations gardent celle qu’elles ont acceptée">
        <Link className="btn primary" href="/finance/settings" prefetch={false}>Modifier la commission</Link>
      </PageHeader>
      <SectionTabs tabs={FINANCE_TABS} current="/finance/settings" label="Finance" />
      <SectionTabs tabs={VERSION_TABS} current="/finance/commission/versions" label="Historique des règles" />
      {countries.ok && countries.data && countries.data.length > 1 && (
        <CountryPicker countries={countries.data} current={countryId} path="/finance/commission/versions" allLabel="Pays par défaut" />
      )}
      <Card>
        {versions.ok && versions.data ? <CommissionHistory versions={versions.data} /> : <LoadError message={versions.error ?? 'Historique indisponible.'} />}
      </Card>
    </>
  );
}
