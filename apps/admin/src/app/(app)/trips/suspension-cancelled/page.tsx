import Link from 'next/link';
import type { Metadata } from 'next';
import { Counter, LoadError, SuspensionCancelledTable } from '@/components/Stage8VerifViews';
import { PageHeader, Pager, intParam, oneOf } from '@/components/ui';
import { api } from '@/lib/api';
import { canAccess } from '@/lib/roles';
import { EP8 } from '@/lib/stage8-verif-endpoints';
import { currentRole } from '@/lib/stage8-verif-server';
import { retryRefunds } from './actions';
import { OUTCOME_FILTERS, REFUND_RETRY_ROLES, asPage, totalsOf, type SuspensionCancelledTrip } from '@/lib/stage8-verif-model';

export const metadata: Metadata = { title: 'Trajets annulés par suspension' };

/** A13 : trajets annulés à cause de la suspension d'un conducteur, avec le sort des réservations. */
export default async function SuspensionCancelled({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const outcome = oneOf(sp.outcome, ['failed'] as const);
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 25;
  const [result, role] = await Promise.all([api<unknown>(EP8.tripsSuspensionCancelled, { query: { outcome, take, skip } }), currentRole()]);
  const canRetry = !!role && canAccess(role, { roles: REFUND_RETRY_ROLES });
  const back = `/trips/suspension-cancelled${outcome || skip ? `?${new URLSearchParams({ ...(outcome ? { outcome } : {}), ...(skip ? { skip: String(skip) } : {}) })}` : ''}`;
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
          {totals.failed > 0 && <p className="field-error" role="alert">Des remboursements ont échoué : ces lignes sont encadrées. {canRetry ? 'Utilisez « Reprendre les remboursements » sur chaque ligne.' : 'La modération ou la finance peut les reprendre.'}</p>}
          <SuspensionCancelledTable items={page.items} canRetry={canRetry} retryAction={retryRefunds} backTo={back} />
          <Pager path="/trips/suspension-cancelled" query={{ outcome }} take={take} skip={skip} count={page.items.length} />
        </>
      )}
    </>
  );
}
