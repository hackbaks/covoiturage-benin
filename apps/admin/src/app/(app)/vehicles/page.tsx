import type { Metadata } from 'next';
import { VehicleQueue, type VehicleRow } from '@/components/VerificationViews';
import { PageHeader, Pager, intParam } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { EP } from '@/lib/endpoints';

export const metadata: Metadata = { title: 'Véhicules à vérifier' };

export default async function VehiclesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const skip = intParam((await searchParams).skip, 0, 0, 100_000);
  const take = 25;
  const rows = await apiOrThrow<VehicleRow[]>(EP.vehiclesPending, { take, skip });

  return (
    <>
      <PageHeader title="Véhicules à vérifier" subtitle="Les plus anciens en premier" />
      <p className="muted">Les photos et justificatifs ne sont chargés qu’à la demande, dans la fiche du véhicule ; chaque affichage est journalisé.</p>
      <VehicleQueue rows={rows} />
      <Pager path="/vehicles" query={{}} take={take} skip={skip} count={rows.length} />
    </>
  );
}
