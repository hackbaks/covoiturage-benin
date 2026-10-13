import type { Metadata } from 'next';
import { IdentityQueue, type IdentityRow } from '@/components/VerificationViews';
import { PageHeader, Pager, intParam } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';

export const metadata: Metadata = { title: 'Vérification d’identité' };

export default async function IdentityPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const skip = intParam((await searchParams).skip, 0, 0, 100_000);
  const take = 25;
  const rows = await apiOrThrow<IdentityRow[]>(EP.identityPending, { take, skip });

  return (
    <>
      <PageHeader title="Vérification d’identité" subtitle="Dossiers en attente, les plus anciens en premier" />
      <p className="muted">
        Les numéros sont masqués. La consultation d’une pièce est enregistrée dans le journal d’audit. Les documents refusés sont purgés après le délai de conservation.
      </p>
      <IdentityQueue rows={rows} />
      <Pager path="/identity" query={{}} take={take} skip={skip} count={rows.length} />
    </>
  );
}
