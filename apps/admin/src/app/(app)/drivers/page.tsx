import Link from 'next/link';
import type { Metadata } from 'next';
import { DriverStatusBadge, ToneBadge } from '@/components/Stage8VerifViews';
import { PageHeader, Pager, Table, intParam, oneOf } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { displayName, formatDate } from '@/lib/format';
import { DRIVER_STATUS, DRIVER_STATUSES, filterDrivers, serverStatusFor, type DriverStatus } from '@/lib/stage8-verif-model';

export const metadata: Metadata = { title: 'Dossiers conducteurs' };

interface Row {
  userId: string;
  verificationStatus: string;
  suspended: boolean;
  /** Statut du cahier (brouillon, en examen, approuvé, refusé, suspendu, expiré), calculé par l'API. */
  status?: string;
  suspendedFor?: string | null;
  complementsRequested?: boolean;
  createdAt: string;
  user: { firstName: string | null; lastName: string | null; phone: string };
}

/** Filtre par statut du cahier ; « Tous » = aucun filtre. */
const TABS: { status: DriverStatus | ''; label: string }[] = [
  { status: 'PENDING_REVIEW', label: DRIVER_STATUS.PENDING_REVIEW.label },
  { status: 'DRAFT', label: DRIVER_STATUS.DRAFT.label },
  { status: 'APPROVED', label: DRIVER_STATUS.APPROVED.label },
  { status: 'REJECTED', label: DRIVER_STATUS.REJECTED.label },
  { status: 'SUSPENDED', label: DRIVER_STATUS.SUSPENDED.label },
  { status: 'EXPIRED', label: DRIVER_STATUS.EXPIRED.label },
  { status: '', label: 'Tous' },
];

export default async function Drivers({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  // « status= » (vide) = tous ; une valeur inconnue retombe sur « en examen ».
  const status: DriverStatus | '' = sp.status === '' ? '' : (oneOf(sp.status, DRIVER_STATUSES) ?? 'PENDING_REVIEW');
  const skip = intParam(sp.skip, 0, 0, 100_000);
  // L'API filtre sur le statut de vérification (approuvé, refusé) ; les autres statuts du cahier sont calculés :
  // on charge alors une page plus large et on filtre ici.
  const serverStatus = serverStatusFor(status || undefined);
  const clientFiltered = !!status && !serverStatus;
  const take = clientFiltered ? 100 : 25;
  const loaded = await apiOrThrow<Row[]>('/admin/drivers', { status: serverStatus, take, skip });
  const rows = filterDrivers(loaded, status || undefined);

  return (
    <>
      <PageHeader title="Dossiers conducteurs" subtitle="Les plus anciens en premier" />
      {clientFiltered && <p className="muted small">Ce statut est calculé : le filtre porte sur les {take} dossiers chargés à partir du rang {skip + 1}.</p>}
      <nav className="row" aria-label="Filtrer par statut" style={{ marginBottom: '1rem' }}>
        {TABS.map((t) => (
          <Link key={t.label} className={`btn${t.status === status ? ' primary' : ''}`} aria-current={t.status === status ? 'true' : undefined} prefetch={false} href={t.status ? `/drivers?status=${t.status}` : '/drivers?status='}>{t.label}</Link>
        ))}
      </nav>
      <Table head={['Conducteur', 'Téléphone', 'Statut du dossier', 'Inscrit le', '']} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.userId}>
            <td>{displayName(r.user)}</td>
            <td>{r.user.phone}</td>
            <td>
              <DriverStatusBadge driver={r} /> {r.complementsRequested && <ToneBadge label="Compléments demandés" tone="warn" />}
            </td>
            <td>{formatDate(r.createdAt)}</td>
            <td className="right"><Link className="btn" prefetch={false} href={`/drivers/${r.userId}`}>Examiner</Link></td>
          </tr>
        ))}
      </Table>
      <Pager path="/drivers" query={{ status }} take={take} skip={skip} count={loaded.length} />
    </>
  );
}
