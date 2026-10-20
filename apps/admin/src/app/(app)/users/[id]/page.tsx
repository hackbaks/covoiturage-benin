import Link from 'next/link';
import type { Metadata } from 'next';
import { Card, Field, KeyValue, PageHeader, StatusBadge, Table } from '@/components/ui';
import { SubmitButton } from '@/components/SubmitButton';
import { LoadError, SuspensionTripsSummary } from '@/components/Stage8VerifViews';
import { api, apiOrThrow } from '@/lib/api';
import { EP8 } from '@/lib/stage8-verif-endpoints';
import { asPage, type SuspensionCancelledTrip } from '@/lib/stage8-verif-model';
import { displayName, FLAG_LABELS, formatDate, formatDateTime, label, REASON_LABELS } from '@/lib/format';
import { suspendUser } from '../actions';

export const metadata: Metadata = { title: 'Utilisateur' };

interface Detail {
  id: string;
  phone: string;
  firstName: string | null;
  lastName: string | null;
  district: string | null;
  status: string;
  consentAt: string | null;
  createdAt: string;
  driver: { verificationStatus: string; suspended: boolean; rejectionReason: string | null } | null;
  adminRole: { role: string } | null;
  tripsAsDriver: number;
  bookingsAsPassenger: number;
  reportsMade: number;
  rating: number | null;
  ratingCount: number;
  reportsAgainst: { id: string; reason: string; status: string; createdAt: string }[];
  flags: { id: string; kind: string; status: string; day: string }[];
}

export default async function UserDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const u = await apiOrThrow<Detail>(`/admin/users/${id}`); // la consultation est journalisée par l'API
  // Bilan des trajets annulés à la suspension (contrat M7) : réservé aux rôles autorisés (un 403 masque simplement le bloc).
  // L'API n'a pas de filtre par conducteur : on lit la liste (100 plus récents) et on garde ceux de cette personne.
  const cancelled = u.driver ? await api<unknown>(EP8.tripsSuspensionCancelled, { query: { take: 100 } }) : null;
  const cancelledTrips = cancelled?.ok ? asPage<SuspensionCancelledTrip>(cancelled.data).items.filter((t) => t.driverId === u.id) : [];

  return (
    <>
      <PageHeader title={displayName(u)} subtitle={u.phone}>
        <Link className="btn" prefetch={false} href="/users">← Retour à la liste</Link>
      </PageHeader>

      <Card title="Profil">
        <KeyValue
          items={[
            ['Statut', <StatusBadge key="s" status={u.status} />],
            ['Quartier', u.district ?? '—'],
            ['Inscrit le', formatDate(u.createdAt)],
            ['Consentement', u.consentAt ? formatDateTime(u.consentAt) : 'Non enregistré'],
            ['Rôle d’administration', u.adminRole?.role ?? '—'],
            ['Note', u.rating ? `${u.rating.toFixed(1)} / 5 (${u.ratingCount} avis)` : 'Aucun avis'],
            ['Trajets publiés', u.tripsAsDriver],
            ['Réservations (passager)', u.bookingsAsPassenger],
            ['Signalements émis', u.reportsMade],
          ]}
        />
        {u.driver && (
          <p>
            Conducteur : <StatusBadge status={u.driver.verificationStatus} /> {u.driver.suspended && <StatusBadge status="SUSPENDED" />}{' '}
            <Link href={`/drivers/${u.id}`} prefetch={false}>voir le dossier</Link>
          </p>
        )}
      </Card>

      <Card title="Signalements reçus">
        <Table head={['Motif', 'Statut', 'Date', '']} empty={u.reportsAgainst.length === 0}>
          {u.reportsAgainst.map((r) => (
            <tr key={r.id}>
              <td>{label(REASON_LABELS, r.reason)}</td>
              <td><StatusBadge status={r.status} /></td>
              <td>{formatDate(r.createdAt)}</td>
              <td className="right"><Link className="btn" prefetch={false} href={`/reports/${r.id}`}>Voir</Link></td>
            </tr>
          ))}
        </Table>
      </Card>

      <Card title="Comportements inhabituels détectés">
        <Table head={['Constat', 'Jour', 'Statut']} empty={u.flags.length === 0}>
          {u.flags.map((f) => (
            <tr key={f.id}>
              <td>{label(FLAG_LABELS, f.kind)}</td>
              <td>{f.day}</td>
              <td><StatusBadge status={f.status} /></td>
            </tr>
          ))}
        </Table>
      </Card>

      {u.status !== 'DELETED' && (
        <Card title={u.status === 'SUSPENDED' ? 'Réactivation' : 'Suspension du compte'}>
          <form action={suspendUser} className="stack">
            <input type="hidden" name="id" value={u.id} />
            <input type="hidden" name="suspended" value={u.status === 'SUSPENDED' ? 'false' : 'true'} />
            {u.status !== 'SUSPENDED' && (
              <>
                <Field label="Motif (journalisé)"><input name="reason" maxLength={500} required /></Field>
                <p className="muted small">La suspension est immédiate : l’accès est coupé, les trajets à venir sont annulés et les passagers concernés sont prévenus. Réservée à la modération.</p>
              </>
            )}
            <div>
              <SubmitButton
                variant={u.status === 'SUSPENDED' ? 'primary' : 'danger'}
                confirm={u.status === 'SUSPENDED' ? 'Réactiver ce compte ?' : 'Suspendre ce compte immédiatement ?'}
              >
                {u.status === 'SUSPENDED' ? 'Réactiver' : 'Suspendre'}
              </SubmitButton>
            </div>
          </form>
        </Card>
      )}

      {cancelled && cancelled.status !== 403 && (
        <Card title="Bilan des trajets annulés à la suspension">
          {cancelled.ok ? <SuspensionTripsSummary items={cancelledTrips} /> : <LoadError message={cancelled.error ?? 'Le bilan est indisponible.'} />}
        </Card>
      )}
    </>
  );
}
