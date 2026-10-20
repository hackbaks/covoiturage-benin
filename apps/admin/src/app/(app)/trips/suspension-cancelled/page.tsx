import Link from 'next/link';
import type { Metadata } from 'next';
import { Counter, LoadError, SuspensionCancelledTable } from '@/components/Stage8VerifViews';
import { PageHeader, Pager, intParam, oneOf } from '@/components/ui';
import { api } from '@/lib/api';
import { EP8 } from '@/lib/stage8-verif-endpoints';
import { OUTCOME_FILTERS, asPage, totalsOf, type SuspensionCancelledTrip } from '@/lib/stage8-verif-model';

export const metadata: Metadata = { title: 'Trajets annulés par suspension' };

/** A13 : trajets annulés à cause de la suspension d'un conducteur, avec le sort des réservations. */
export default async function SuspensionCancelled({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const outcome = oneOf(sp.outcome, ['failed'] as const);
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 25;
  const result = await api<unknown>(EP8.tripsSuspensionCancelled, { query: { outcome, take, skip } });
  const page = result.ok ? asPage<SuspensionCancelledTrip>(result.data) : null;
  const totals = page ? totalsOf(page.items) : null;

  return (
    <>
      <PageHeader title="Trajets annulés par suspension" subtitle="Les plus récents en premier" />
      <nav className="row" aria-label="Filtrer par issue" style={{ marginBottom: 'var(--space-4)' }}>
        {OUTCOME_FILTERS.map((f) => (
          <Link key={f.label} className={`btn${(f.key || undefined) === outcome ? ' primary' : ''}`} prefetch={false} href={f.key ? `/trips/suspension-cancelled?outcome=${f.key}` : '/trips/suspension-cancelled'}>
            {f.label}
          </Link>
        ))}
      </nav>

      {!page || !totals ? (
        <LoadError message={result.error ?? 'La liste est indisponible.'}>
          {' '}<Link href="/trips/suspension-cancelled" prefetch={false}>Réessayer</Link>
        </LoadError>
      ) : (
        <>
          <div className="grid">
            <Counter title="Trajets" value={page.total} />
            <Counter title="Échecs à reprendre (page)" value={totals.failed} alert={totals.failed > 0} />
          </div>
          {totals.failed > 0 && <p className="field-error" role="alert">Des annulations ont échoué : ces lignes sont encadrées et à reprendre à la main.</p>}
          <SuspensionCancelledTable items={page.items} />
          <Pager path="/trips/suspension-cancelled" query={{ outcome }} take={take} skip={skip} count={page.items.length} />
        </>
      )}
    </>
  );
}
