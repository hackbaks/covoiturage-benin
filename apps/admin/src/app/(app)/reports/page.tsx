import Link from 'next/link';
import type { Metadata } from 'next';
import { PageHeader, Pager, StatusBadge, Table, intParam, oneOf } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { displayName, formatDateTime, label, REASON_LABELS } from '@/lib/format';

export const metadata: Metadata = { title: 'Signalements' };

interface Row {
  id: string;
  reason: string;
  status: string;
  createdAt: string;
  messageId: string | null;
  author: { id: string; firstName: string | null } | null;
  target: { id: string; firstName: string | null; status: string } | null;
}

const TABS = [['OPEN', 'Ouverts'], ['IN_REVIEW', 'En cours'], ['RESOLVED', 'Traités'], ['DISMISSED', 'Classés'], ['', 'Tous']] as const;

export default async function Reports({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = sp.status === '' ? '' : (oneOf(sp.status, ['OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED'] as const) ?? 'OPEN');
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 25;
  const rows = await apiOrThrow<Row[]>('/admin/reports', { status: status || undefined, take, skip });

  return (
    <>
      <PageHeader title="Signalements" subtitle="Les plus anciens en premier" />
      <nav className="row" aria-label="Filtrer par statut" style={{ marginBottom: '1rem' }}>
        {TABS.map(([s, text]) => (
          <Link key={text} className={`btn${s === status ? ' primary' : ''}`} prefetch={false} href={`/reports?status=${s}`}>{text}</Link>
        ))}
      </nav>
      <Table head={['Date', 'Motif', 'Signalé par', 'Personne visée', 'Statut', '']} empty={rows.length === 0}>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>{formatDateTime(r.createdAt)}</td>
            <td>{label(REASON_LABELS, r.reason)} {r.messageId && <span className="muted small">(message)</span>}</td>
            <td>{displayName(r.author)}</td>
            <td>{r.target ? <>{displayName(r.target)} {r.target.status === 'SUSPENDED' && <StatusBadge status="SUSPENDED" />}</> : '—'}</td>
            <td><StatusBadge status={r.status} /></td>
            <td className="right"><Link className="btn" prefetch={false} href={`/reports/${r.id}`}>Traiter</Link></td>
          </tr>
        ))}
      </Table>
      <Pager path="/reports" query={{ status }} take={take} skip={skip} count={rows.length} />
    </>
  );
}
