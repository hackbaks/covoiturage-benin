import Link from 'next/link';
import type { Metadata } from 'next';
import { PageHeader, Pager, StatusBadge, Table, intParam, oneOf } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { displayName, formatDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Dossiers conducteurs' };

interface Row {
  userId: string;
  verificationStatus: string;
  suspended: boolean;
  createdAt: string;
  user: { firstName: string | null; lastName: string | null; phone: string };
}

const TABS = [
  { status: 'UNDER_REVIEW', label: 'À vérifier' },
  { status: 'SUBMITTED', label: 'Soumis' },
  { status: 'TO_COMPLETE', label: 'À compléter' },
  { status: 'VERIFIED', label: 'Vérifiés' },
  { status: 'REJECTED', label: 'Refusés' },
  { status: '', label: 'Tous' },
];

export default async function Drivers({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  // « status= » (vide) = tous ; une valeur inconnue retombe sur « à vérifier ».
  const status = sp.status === '' ? '' : (oneOf(sp.status, TABS.map((t) => t.status).filter(Boolean)) ?? 'UNDER_REVIEW');
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 25;
  const rows = await apiOrThrow<Row[]>('/admin/drivers', { status: status || undefined, take, skip });

  return (
    <>
      <PageHeader title="Dossiers conducteurs" subtitle="Les plus anciens en premier" />
      <nav className="row" aria-label="Filtrer par statut" style={{ marginBottom: '1rem' }}>
        {TABS.map((t) => (
          <Link key={t.label} className={`btn${t.status === status ? ' primary' : ''}`} prefetch={false} href={t.status ? `/drivers?status=${t.status}` : '/drivers?status='}>{t.label}</Link>
        ))}
      </nav>
      <Table head={['Conducteur', 'Téléphone', 'Statut', 'Inscrit le', '']} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.userId}>
            <td>{displayName(r.user)}</td>
            <td>{r.user.phone}</td>
            <td>
              <StatusBadge status={r.verificationStatus} /> {r.suspended && <StatusBadge status="SUSPENDED" />}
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
