import Link from 'next/link';
import type { Metadata } from 'next';
import { Field, PageHeader, Table, one } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: "Journal d'audit" };

interface Entry {
  id: string;
  actorId: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const action = one(sp.action);
  const rawActor = one(sp.actorId);
  const actorId = rawActor && /^[0-9a-f-]{36}$/i.test(rawActor) ? rawActor : undefined;
  const rawBefore = one(sp.before);
  const before = rawBefore && !Number.isNaN(Date.parse(rawBefore)) ? rawBefore : undefined;
  const take = 50;
  const rows = await apiOrThrow<Entry[]>('/admin/audit-logs', { action, actorId, before, take });
  const older = rows.length === take ? rows[rows.length - 1].createdAt : null;

  return (
    <>
      <PageHeader title="Journal d’audit" subtitle="Actions sensibles : consultations de pièces, décisions, suspensions, exports, changements de paramètres" />
      <form className="row card" method="get">
        <Field label="Action contient"><input name="action" defaultValue={action} placeholder="SUSPENDED, EXPORT…" /></Field>
        <Field label="Identifiant de l’acteur"><input name="actorId" defaultValue={actorId} placeholder="UUID" /></Field>
        <SubmitButton variant="primary" pendingText="Recherche…">Filtrer</SubmitButton>
      </form>
      <Table head={['Date', 'Action', 'Acteur', 'Cible', 'Détail']} empty={rows.length === 0}>
        {rows.map((e) => (
          <tr key={e.id}>
            <td>{formatDateTime(e.createdAt)}</td>
            <td><code>{e.action}</code></td>
            <td className="small">{e.actorId ? <Link href={`/users/${e.actorId}`} prefetch={false}>{e.actorId.slice(0, 8)}…</Link> : 'Système'}</td>
            <td className="small">{e.targetType ? `${e.targetType} ${e.targetId ? `${e.targetId.slice(0, 8)}…` : ''}` : '—'}</td>
            <td className="small"><code style={{ wordBreak: 'break-word' }}>{e.metadata ? JSON.stringify(e.metadata) : '—'}</code></td>
          </tr>
        ))}
      </Table>
      {older && (
        <nav className="pager" aria-label="Pagination">
          <Link className="btn" prefetch={false} href={`/audit?${new URLSearchParams({ ...(action ? { action } : {}), ...(actorId ? { actorId } : {}), before: older })}`}>Plus anciens →</Link>
        </nav>
      )}
    </>
  );
}
