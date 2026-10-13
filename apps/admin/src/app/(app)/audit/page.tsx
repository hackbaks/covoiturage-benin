import Link from 'next/link';
import type { Metadata } from 'next';
import { Field, PageHeader, Table, one } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { ACTION_CHIPS, TARGET_TYPES, filterByTarget } from '@/lib/audit';
import { EP } from '@/lib/endpoints';
import type { AuditEntry } from '@/lib/finance';
import { formatDateTime } from '@/lib/format';

export const metadata: Metadata = { title: "Journal d'audit" };

export default async function Audit({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const action = one(sp.action);
  const rawActor = one(sp.actorId);
  const actorId = rawActor && /^[0-9a-f-]{36}$/i.test(rawActor) ? rawActor : undefined;
  const rawBefore = one(sp.before);
  const before = rawBefore && !Number.isNaN(Date.parse(rawBefore)) ? rawBefore : undefined;
  const target = one(sp.target);
  const take = 50;
  const fetched = await apiOrThrow<AuditEntry[]>(EP.auditLogs, { action, actorId, before, take });
  const rows = filterByTarget(fetched, target);
  const older = fetched.length === take ? fetched[fetched.length - 1].createdAt : null;
  const keep = { ...(action ? { action } : {}), ...(actorId ? { actorId } : {}), ...(target ? { target } : {}) };
  const csv = new URLSearchParams({ ...keep, ...(before ? { before } : {}) }).toString();

  return (
    <>
      <PageHeader title="Journal d’audit" subtitle="Actions sensibles : consultations de pièces, décisions, suspensions, exports, changements de paramètres. Le journal ne se modifie pas.">
        <a className="btn" href={`/api/audit.csv${csv ? `?${csv}` : ''}`}>Exporter (.csv)</a>
      </PageHeader>
      <nav className="row" aria-label="Familles d’actions" style={{ marginBottom: '1rem' }}>
        {ACTION_CHIPS.map(([prefix, text]) => (
          <Link key={prefix} className={`btn${action === prefix ? ' primary' : ''}`} prefetch={false} href={`/audit?action=${prefix}`}>{text}</Link>
        ))}
      </nav>
      <form className="row card" method="get">
        <Field label="Action contient"><input name="action" defaultValue={action} placeholder="SUSPENDED, EXPORT…" /></Field>
        <Field label="Identifiant de l’acteur"><input name="actorId" defaultValue={actorId} placeholder="UUID" /></Field>
        <Field label="Type de cible">
          <select name="target" defaultValue={target ?? ''}>
            <option value="">Toutes</option>
            {TARGET_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </Field>
        <Field label="Avant le"><input type="date" name="before" defaultValue={before?.slice(0, 10)} /></Field>
        <SubmitButton variant="primary" pendingText="Recherche…">Filtrer</SubmitButton>
        <Link className="btn" href="/audit" prefetch={false}>Réinitialiser</Link>
      </form>
      <Table head={['Date', 'Action', 'Acteur', 'Cible', 'Détail']} empty={rows.length === 0}>
        {rows.map((e) => (
          <tr key={e.id}>
            <td>{formatDateTime(e.createdAt)}</td>
            <td><code>{e.action}</code></td>
            <td className="small">{e.actorId ? <Link href={`/users/${e.actorId}`} prefetch={false}>{e.actorId.slice(0, 8)}…</Link> : 'Système'}</td>
            <td className="small">{e.targetType ? `${e.targetType} ${e.targetId ? `${e.targetId.slice(0, 8)}…` : ''}` : '—'}</td>
            <td className="small"><code className="wrap">{e.metadata ? JSON.stringify(e.metadata) : '—'}</code></td>
          </tr>
        ))}
      </Table>
      {target && <p className="muted small">Le filtre « type de cible » s’applique à la page affichée ({fetched.length} entrées).</p>}
      {older && (
        <nav className="pager" aria-label="Pagination">
          <Link className="btn" prefetch={false} href={`/audit?${new URLSearchParams({ ...keep, before: older })}`}>Plus anciens →</Link>
        </nav>
      )}
    </>
  );
}
