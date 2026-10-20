import Link from 'next/link';
import type { Metadata } from 'next';
import { BlockedVehiclesTable, Counter, LoadError } from '@/components/Stage8VerifViews';
import { PageHeader, Pager, intParam } from '@/components/ui';
import { api } from '@/lib/api';
import { canAccess } from '@/lib/roles';
import { EP8 } from '@/lib/stage8-verif-endpoints';
import { DOCUMENT_REVIEW_ROLES, DRIVER_FILE_ROLES, asPage, type BlockedVehicle } from '@/lib/stage8-verif-model';
import { currentRole } from '@/lib/stage8-verif-server';

export const metadata: Metadata = { title: 'Véhicules bloqués' };

/** A12 : véhicules actifs qui ne remplissent pas les pièces exigées de leur pays. */
export default async function BlockedVehicles({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const skip = intParam((await searchParams).skip, 0, 0, 100_000);
  const take = 25;
  const [result, role] = await Promise.all([api<unknown>(EP8.vehiclesBlocked, { query: { take, skip } }), currentRole()]);
  const page = result.ok ? asPage<BlockedVehicle>(result.data) : null;

  return (
    <>
      <PageHeader title="Véhicules bloqués" subtitle="Un véhicule bloqué ne peut plus servir à publier un trajet" />
      {!page ? (
        <LoadError message={result.error ?? 'La liste est indisponible.'}>
          {' '}<Link href="/vehicles/blocked" prefetch={false}>Réessayer</Link>
        </LoadError>
      ) : (
        <>
          <div className="grid"><Counter title="Véhicules bloqués" value={page.total} alert={page.total > 0} /></div>
          <BlockedVehiclesTable
            items={page.items}
            canOpenDriver={!!role && canAccess(role, { roles: DRIVER_FILE_ROLES })}
            canOpenVehicle={!!role && canAccess(role, { roles: DOCUMENT_REVIEW_ROLES })}
          />
          <Pager path="/vehicles/blocked" query={{}} take={take} skip={skip} count={page.items.length} />
        </>
      )}
    </>
  );
}
