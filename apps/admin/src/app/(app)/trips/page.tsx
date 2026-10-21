import Link from 'next/link';
import type { Metadata } from 'next';
import { Field, PageHeader, Pager, StatusBadge, Table, intParam, one, oneOf } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { TRIP_STATUS_OPTIONS, displayName, formatDateTime } from '@/lib/format';
import { bookingModeLabel, distanceKm, formatTripMoney } from '@/lib/stage8-verif-model';
import { TRIP_STATUSES, priceLabel, tripDisplayStatus } from '@/lib/trips';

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
    /** Étape 8 : mode de réservation, devise, distance figée (`null` si inconnue) et corridor (`null` hors corridor). */
    bookingMode: string | null;
    currencyCode: string;
    distanceM: number | null;
    corridorId: string | null;
    corridor: { id: string; label: string } | null;
    /** Statut du paiement le plus récent, si l'API le fournit. */
    paymentStatus?: string | null;
    driver: { userId: string; user: { firstName: string | null } };
    _count: { bookings: number };
  }[];
  total: number;
}

export default async function Trips({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const status = oneOf(sp.status, TRIP_STATUSES);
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
            {TRIP_STATUS_OPTIONS.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
          </select>
        </Field>
        <Field label="Du"><input type="date" name="from" defaultValue={from} /></Field>
        <Field label="Au"><input type="date" name="to" defaultValue={to} /></Field>
        <SubmitButton variant="primary" pendingText="Recherche…">Filtrer</SubmitButton>
      </form>
      <Table head={['Départ', 'Trajet', 'Conducteur', 'Places', 'Mode', 'Prix par place', 'Devise', 'Corridor', 'Distance figée', 'Statut', 'Paiement', '']} empty={items.length === 0}>
        {items.map((t) => (
          <tr key={t.id}>
            <td>{formatDateTime(t.departureAt)}</td>
            <td>{t.originLabel} → {t.destinationLabel}</td>
            <td><Link href={`/users/${t.driver.userId}`} prefetch={false}>{displayName(t.driver.user)}</Link></td>
            <td>{t.seatsTotal - t.seatsAvailable}/{t.seatsTotal} · {t._count.bookings} demande{t._count.bookings > 1 ? 's' : ''}</td>
            <td>{bookingModeLabel(t.bookingMode)}</td>
            <td>{priceLabel(t.fareXof, (n) => formatTripMoney(n, t.currencyCode))}</td>
            <td>{t.currencyCode}</td>
            <td>{t.corridor ? t.corridor.label : <span className="muted">Hors corridor</span>}</td>
            <td>{distanceKm(t.distanceM)}</td>
            <td><StatusBadge status={tripDisplayStatus(t.status, t.seatsAvailable)} /></td>
            <td>{t.paymentStatus ? <StatusBadge status={t.paymentStatus} /> : <span className="muted">—</span>}</td>
            <td className="right"><Link className="btn" prefetch={false} href={`/trips/${t.id}`}>Ouvrir</Link></td>
          </tr>
        ))}
      </Table>
      <Pager path="/trips" query={{ status, from, to }} take={take} skip={skip} count={items.length} />
    </>
  );
}
