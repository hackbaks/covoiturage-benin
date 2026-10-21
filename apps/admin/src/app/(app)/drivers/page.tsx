import Link from 'next/link';
import type { Metadata } from 'next';
import { DriverStatusBadge, ToneBadge } from '@/components/Stage8VerifViews';
import { PageHeader, Pager, Table, intParam, oneOf } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { displayName, formatDate, formatDateTime } from '@/lib/format';
import { DRIVER_STATUS, DRIVER_STATUSES, suspensionCauseLabel, type DriverStatus } from '@/lib/stage8-verif-model';

export const metadata: Metadata = { title: 'Dossiers conducteurs' };

interface Row {
  userId: string;
  verificationStatus: string;
  suspended: boolean;
  /** Statut du cahier (brouillon, en examen, approuvé, refusé, suspendu, expiré), calculé par l'API. */
  status?: string;
  suspendedFor?: string | null;
  /** Renseignés par la liste (`null` si le conducteur n'est pas suspendu). */
  suspendedAt?: string | null;
  suspensionReason?: string | null;
  complementsRequested?: boolean;
  createdAt: string;
  user: { firstName: string | null; lastName: string | null; phone: string };
}

/** Filtre par statut du cahier ; « Tous » = aucun filtre. Le filtre est appliqué par l'API. */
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
  const take = 25;
  const rows = await apiOrThrow<Row[]>('/admin/drivers', { status: status || undefined, take, skip });

  return (
    <>
      <PageHeader title="Dossiers conducteurs" subtitle="Les plus anciens en premier" />
      <nav className="row" aria-label="Filtrer par statut" style={{ marginBottom: '1rem' }}>
        {TABS.map((t) => (
          <Link key={t.label} className={`btn${t.status === status ? ' primary' : ''}`} aria-current={t.status === status ? 'true' : undefined} prefetch={false} href={t.status ? `/drivers?status=${t.status}` : '/drivers?status='}>{t.label}</Link>
        ))}
      </nav>
      <Table head={['Conducteur', 'Téléphone', 'Statut du dossier', 'Suspension', 'Inscrit le', '']} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.userId}>
            <td>{displayName(r.user)}</td>
            <td>{r.user.phone}</td>
            <td>
              <DriverStatusBadge driver={r} /> {r.complementsRequested && <ToneBadge label="Compléments demandés" tone="warn" />}
            </td>
            <td className="wide-cell">
              {r.suspended || r.suspendedAt ? (
                <div className="stack">
                  {r.suspendedAt && <div>Depuis le {formatDateTime(r.suspendedAt)}</div>}
                  {suspensionCauseLabel(r.suspendedFor) && <div className="muted small">{suspensionCauseLabel(r.suspendedFor)}</div>}
                  <div>{r.suspensionReason ? `Motif : ${r.suspensionReason}` : <span className="muted">Aucun motif enregistré</span>}</div>
                </div>
              ) : <span className="muted">—</span>}
            </td>
            <td>{formatDate(r.createdAt)}</td>
            <td className="right"><Link className="btn" prefetch={false} href={`/drivers/${r.userId}`}>Examiner</Link></td>
          </tr>
        ))}
      </Table>
      <Pager path="/drivers" query={{ status }} take={take} skip={skip} count={rows.length} />
    </>
  );
}
