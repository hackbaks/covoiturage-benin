import Link from 'next/link';
import type { Metadata } from 'next';
import { Field, PageHeader, Pager, StatusBadge, Table, intParam, one, oneOf } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { displayName, formatDate } from '@/lib/format';

export const metadata: Metadata = { title: 'Utilisateurs' };

interface Page {
  items: { id: string; phone: string; firstName: string | null; lastName: string | null; status: string; createdAt: string; driver: { verificationStatus: string; suspended: boolean } | null }[];
  total: number;
}

export default async function Users({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const search = one(sp.search);
  const status = oneOf(sp.status, ['ACTIVE', 'SUSPENDED', 'DELETED'] as const);
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 25;
  const { items, total } = await apiOrThrow<Page>('/admin/users', { search, status, take, skip });

  return (
    <>
      <PageHeader title="Utilisateurs" subtitle={`${total} compte${total > 1 ? 's' : ''}`} />
      <form className="row card" method="get">
        <Field label="Nom ou téléphone"><input name="search" defaultValue={search} placeholder="Awa, +22901…" /></Field>
        <Field label="Statut">
          <select name="status" defaultValue={status ?? ''}>
            <option value="">Tous</option>
            <option value="ACTIVE">Actifs</option>
            <option value="SUSPENDED">Suspendus</option>
            <option value="DELETED">Supprimés</option>
          </select>
        </Field>
        <SubmitButton variant="primary" pendingText="Recherche…">Rechercher</SubmitButton>
      </form>
      <Table head={['Nom', 'Téléphone', 'Statut', 'Conducteur', 'Inscrit le', '']} empty={items.length === 0}>
        {items.map((u) => (
          <tr key={u.id}>
            <td>{displayName(u)}</td>
            <td>{u.phone}</td>
            <td><StatusBadge status={u.status} /></td>
            <td>{u.driver ? <StatusBadge status={u.driver.suspended ? 'SUSPENDED' : u.driver.verificationStatus} /> : '—'}</td>
            <td>{formatDate(u.createdAt)}</td>
            <td className="right"><Link className="btn" prefetch={false} href={`/users/${u.id}`}>Ouvrir</Link></td>
          </tr>
        ))}
      </Table>
      <Pager path="/users" query={{ search, status }} take={take} skip={skip} count={items.length} />
    </>
  );
}
