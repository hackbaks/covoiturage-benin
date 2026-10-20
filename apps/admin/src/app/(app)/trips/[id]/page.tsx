import Link from 'next/link';
import type { Metadata } from 'next';
import { Card, Field, KeyValue, PageHeader, StatusBadge, Table } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { apiOrThrow } from '@/lib/api';
import { displayName, formatDateTime } from '@/lib/format';
import { bookingModeLabel, cancelCauseLabel, distanceKm, formatTripMoney } from '@/lib/stage8-verif-model';
import { tripDisplayStatus } from '@/lib/trips';
import { cancelTrip } from '../actions';

export const metadata: Metadata = { title: 'Trajet' };

interface Detail {
  id: string;
  driverId: string;
  originLabel: string;
  destinationLabel: string;
  departureAt: string;
  status: string;
  seatsTotal: number;
  seatsAvailable: number;
  maxDetourMin: number;
  fareXof: number | null;
  suggestedFareXof: number | null;
  notes: string | null;
  /** Étape 8 : mode de réservation, devise, corridor et distance figés à la création. */
  bookingMode?: string | null;
  currencyCode?: string | null;
  corridorId?: string | null;
  corridor?: { label?: string | null } | null;
  distanceM?: number | null;
  cancelReason?: string | null;
  cancelledAt?: string | null;
  vehicle: { brand: string; model: string; color: string; plate: string };
  bookings: { id: string; status: string; seats: number; createdAt: string; paymentStatus?: string | null; passenger: { id: string; firstName: string | null } }[];
}

export default async function TripDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const t = await apiOrThrow<Detail>(`/admin/trips/${id}`);

  return (
    <>
      <PageHeader title={`${t.originLabel} → ${t.destinationLabel}`} subtitle={formatDateTime(t.departureAt)}>
        <Link className="btn" prefetch={false} href="/trips">← Retour à la liste</Link>
      </PageHeader>

      <Card title="Trajet">
        <KeyValue
          items={[
            ['Statut', <StatusBadge key="s" status={tripDisplayStatus(t.status, t.seatsAvailable)} />],
            ['Conducteur', <Link key="d" href={`/users/${t.driverId}`} prefetch={false}>voir le profil</Link>],
            ['Véhicule', `${t.vehicle.brand} ${t.vehicle.model} ${t.vehicle.color} — ${t.vehicle.plate}`],
            ['Places', `${t.seatsTotal - t.seatsAvailable} réservée(s) sur ${t.seatsTotal}`],
            ['Mode de réservation', bookingModeLabel(t.bookingMode)],
            ['Participation', `${formatTripMoney(t.fareXof, t.currencyCode)} (recommandée : ${formatTripMoney(t.suggestedFareXof, t.currencyCode)})`],
            ['Devise', t.currencyCode ?? '—'],
            ['Corridor', t.corridor?.label ?? (t.corridorId ? 'Rattaché à un corridor' : t.corridorId === null ? 'Hors corridor' : '—')],
            ['Distance figée', distanceKm(t.distanceM)],
            ...(t.cancelReason ? ([['Cause de l’annulation', cancelCauseLabel(t.cancelReason)], ['Annulé le', formatDateTime(t.cancelledAt)]] as [string, React.ReactNode][]) : []),
            ['Détour maximal accepté', `${t.maxDetourMin} min`],
            ['Notes du conducteur', t.notes ?? '—'],
          ]}
        />
      </Card>

      <Card title="Réservations">
        <Table head={['Passager', 'Places', 'Statut', 'Paiement', 'Demandée le']} empty={t.bookings.length === 0}>
          {t.bookings.map((b) => (
            <tr key={b.id}>
              <td><Link href={`/users/${b.passenger.id}`} prefetch={false}>{displayName(b.passenger)}</Link></td>
              <td>{b.seats}</td>
              <td><StatusBadge status={b.status} /></td>
              <td>{b.paymentStatus ? <StatusBadge status={b.paymentStatus} /> : <span className="muted">—</span>}</td>
              <td>{formatDateTime(b.createdAt)}</td>
            </tr>
          ))}
        </Table>
      </Card>

      {t.status === 'SCHEDULED' && (
        <Card title="Annuler ce trajet">
          <form action={cancelTrip} className="stack">
            <input type="hidden" name="id" value={t.id} />
            <Field label="Motif (journalisé)"><input name="reason" maxLength={500} required /></Field>
            <p className="muted small">Les réservations sont annulées et les passagers prévenus.</p>
            <div><SubmitButton variant="danger" confirm="Annuler ce trajet et prévenir les passagers ?">Annuler le trajet</SubmitButton></div>
          </form>
        </Card>
      )}
    </>
  );
}
