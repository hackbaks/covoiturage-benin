import Link from 'next/link';
import type { Metadata } from 'next';
import { PageHeader, Card, intParam } from '@/components/ui';
import { apiOrThrow } from '@/lib/api';
import { formatRate } from '@/lib/format';

export const metadata: Metadata = { title: 'Tableau de bord' };

interface Stats {
  period: { days: number };
  users: { total: number; new: number; active: number };
  drivers: { verified: number; pending: number; suspended: number };
  trips: { published: number; byStatus: Record<string, number> };
  bookings: { requested: number; accepted: number; rejected: number; expired: number; cancelled: number; completed: number };
  rates: { matching: number | null; request: number | null; acceptance: number | null; cancellation: number | null; completion: number | null };
  searches: { total: number; withResults: number };
  queues: { openReports: number; openEmergencies: number; openAbuseFlags: number; pendingComments: number; driversToVerify: number };
}

function Stat({ title, value, hint, href, alert }: { title: string; value: React.ReactNode; hint?: string; href?: string; alert?: boolean }) {
  const body = (
    <>
      <div className="muted small">{title}</div>
      <div className="value">{value}</div>
      {hint && <div className="muted small">{hint}</div>}
    </>
  );
  return <div className={`stat${alert ? ' alert' : ''}`}>{href ? <Link href={href} prefetch={false}>{body}</Link> : body}</div>;
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const days = intParam((await searchParams).days, 30, 1, 365);
  const s = await apiOrThrow<Stats>('/admin/stats', { days });
  const q = s.queues;

  return (
    <>
      <PageHeader title="Tableau de bord" subtitle={`Activité des ${s.period.days} derniers jours`}>
        <nav className="row" aria-label="Période">
          {[7, 30, 90].map((d) => (
            <Link key={d} className={`btn${d === days ? ' primary' : ''}`} prefetch={false} href={`/?days=${d}`}>{d} jours</Link>
          ))}
        </nav>
      </PageHeader>

      <h2>À traiter</h2>
      <div className="grid">
        <Stat title="Urgences non traitées" value={q.openEmergencies} href="/emergencies" alert={q.openEmergencies > 0} />
        <Stat title="Dossiers conducteurs à vérifier" value={q.driversToVerify} href="/drivers?status=UNDER_REVIEW" />
        <Stat title="Signalements ouverts" value={q.openReports} href="/reports?status=OPEN" />
        <Stat title="Comportements à examiner" value={q.openAbuseFlags} href="/abuse" />
        <Stat title="Avis à modérer" value={q.pendingComments} href="/reviews" />
      </div>

      <h2>Utilisateurs</h2>
      <div className="grid">
        <Stat title="Comptes" value={s.users.total} />
        <Stat title="Nouveaux" value={s.users.new} />
        <Stat title="Actifs (connectés)" value={s.users.active} />
        <Stat title="Conducteurs vérifiés" value={s.drivers.verified} />
        <Stat title="Conducteurs suspendus" value={s.drivers.suspended} />
      </div>

      <h2>Activité</h2>
      <div className="grid">
        <Stat title="Trajets publiés" value={s.trips.published} />
        <Stat title="Demandes de réservation" value={s.bookings.requested} />
        <Stat title="Réservations acceptées" value={s.bookings.accepted} />
        <Stat title="Trajets effectués" value={s.bookings.completed} />
        <Stat title="Annulations" value={s.bookings.cancelled} />
      </div>

      <Card title="Indicateurs de pilotage">
        <p className="muted small">« — » signifie qu’il n’y a pas encore de données pour calculer le taux (et non un taux nul).</p>
        <div className="grid">
          <Stat title="Taux de matching" value={formatRate(s.rates.matching)} hint={`${s.searches.withResults} recherches avec résultat sur ${s.searches.total}`} />
          <Stat title="Taux de demande" value={formatRate(s.rates.request)} hint="demandes / recherches avec résultat" />
          <Stat title="Taux d’acceptation" value={formatRate(s.rates.acceptance)} hint="acceptées / décidées" />
          <Stat title="Taux d’annulation" value={formatRate(s.rates.cancellation)} hint="annulées / demandes" />
          <Stat title="Taux de réalisation" value={formatRate(s.rates.completion)} hint="effectués / acceptés dont le départ est passé" />
        </div>
      </Card>
    </>
  );
}
