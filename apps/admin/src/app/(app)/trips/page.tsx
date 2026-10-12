import Link from 'next/link';
import type { Metadata } from 'next';
import { Field, PageHeader, Pager, StatusBadge, Table, intParam, one, oneOf } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { displayName, formatDateTime, formatXof } from '@/lib/format';

export const metadata: Metadata = { title: 'Trajets' };

interface Page {
  items: {
    id: string;
    originLabel: string;
    destinationLabel: string;
    departureAt: string;
    status: string;
    seatsTotal: number;
    seatsAvailable: number;
    fareXof: number | null;
    driver: { userId: string; user: { firstName: string | null } };
    _count: { bookings: number };
  }[];
  total: number;
}

export default async function Trips({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = oneOf(sp.status, ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'] as const);
  const isDay = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const from = isDay(one(sp.from));
  const to = isDay(one(sp.to));
  const skip = intParam(sp.skip, 0, 0, 100_000);
  const take = 25;
  // Les dates saisies sont des jours : on couvre la journée entière du dernier jour.
  const { items, total } = await apiOrThrow<Page>('/admin/trips', {
    status,
    from: from ? `${from}T00:00:00+01:00` : undefined,
    to: to ? `${to}T23:59:59+01:00` : undefined,
    take,
    skip,
  });

  return (
    <>
      <PageHeader title="Trajets" subtitle={`${total} trajet${total > 1 ? 's' : ''}`} />
      <form className="row card" method="get">
        <Field label="Statut">
          <select name="status" defaultValue={status ?? ''}>
            <option value="">Tous</option>
            <option value="SCHEDULED">Programmés</option>
            <option value="IN_PROGRESS">En cours</option>
            <option value="COMPLETED">Terminés</option>
            <option value="CANCELLED">Annulés</option>
          </select>
        </Field>
        <Field label="Du"><input type="date" name="from" defaultValue={from} /></Field>
        <Field label="Au"><input type="date" name="to" defaultValue={to} /></Field>
        <SubmitButton variant="primary" pendingText="Recherche…">Filtrer</SubmitButton>
      </form>
      <Table head={['Départ', 'Trajet', 'Conducteur', 'Places', 'Participation', 'Statut', '']} empty={items.length === 0}>
        {items.map((t) => (
          <tr key={t.id}>
            <td>{formatDateTime(t.departureAt)}</td>
            <td>{t.originLabel} → {t.destinationLabel}</td>
            <td><Link href={`/users/${t.driver.userId}`} prefetch={false}>{displayName(t.driver.user)}</Link></td>
            <td>{t.seatsTotal - t.seatsAvailable}/{t.seatsTotal} · {t._count.bookings} demande{t._count.bookings > 1 ? 's' : ''}</td>
            <td>{formatXof(t.fareXof)}</td>
            <td><StatusBadge status={t.status} /></td>
            <td className="right"><Link className="btn" prefetch={false} href={`/trips/${t.id}`}>Ouvrir</Link></td>
          </tr>
        ))}
      </Table>
      <Pager path="/trips" query={{ status, from, to }} take={take} skip={skip} count={items.length} />
    </>
  );
}
