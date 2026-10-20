import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Notice } from '@/components/layout';
import { BookingModeBadge, DemoBadge, seatsLabel } from '@/components/TripCard';
import { formatMoney } from '@/lib/stage8-format';
import { DEMO_COMMISSION_RATE, DEMO_TRIPS, demoCommission, findDemoTrip } from '@/data/demo-trips';

export function generateStaticParams() {
  return DEMO_TRIPS.map((t) => ({ id: t.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const trip = findDemoTrip((await params).id);
  return { title: trip ? `${trip.from} → ${trip.to} à ${trip.departureTime}` : 'Trajet introuvable' };
}

/** W03 : détail d'un trajet, réservation en colonne latérale. Aucun Reveal sur cette page. */
export default async function TripDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const trip = findDemoTrip((await params).id);
  if (!trip) notFound();
  const commission = demoCommission(trip.price);

  return (
    <div className="container container--editorial" style={{ paddingBlock: 'var(--space-12)' }}>
      <p>
        <Link href="/recherche">Retour aux résultats</Link>
      </p>
      <h1 id="titre-page" className="display" style={{ fontSize: 'var(--text-h2)' }}>
        {trip.from} → {trip.to}
      </h1>
      <p>
        <DemoBadge /> <span className="small">Trajet fictif pour illustrer la page. Aucun conducteur réel.</span>
      </p>
      <div className="grid-12">
        <div className="col-8">
          <dl className="kv">
            <dt>Départ</dt>
            <dd>{trip.departureTime}, trajet régulier</dd>
            <dt>Durée</dt>
            <dd>environ {trip.durationMinutes} minutes</dd>
            <dt>Rendez-vous</dt>
            <dd>{trip.meetingPoint}</dd>
            <dt>Réservation</dt>
            <dd>
              <BookingModeBadge mode={trip.bookingMode} /> <Link href="/mode-reservation">Ce que cela change</Link>
            </dd>
            <dt>Places</dt>
            <dd>{seatsLabel(trip.seats)}</dd>
            <dt>Véhicule</dt>
            <dd>{trip.vehicle} (véhicule vérifié)</dd>
          </dl>
          <h2 style={{ fontSize: 'var(--text-h4)' }}>Conducteur</h2>
          <p>
            {trip.driverLabel}, identité vérifiée. Note {trip.rating.toFixed(1)} sur 5 d’après {trip.ratingCount} avis de passagers.
          </p>
          <h2 style={{ fontSize: 'var(--text-h4)' }}>Information du conducteur</h2>
          <p>{trip.note}</p>
          <Notice label="Sécurité" tone="warning">
            <p>
              Notre équipe ne peut pas intervenir sur place. En cas de danger, appelez les secours. Voir <Link href="/securite">les mesures de sécurité</Link>.
            </p>
          </Notice>
        </div>
        <aside className="col-4 card booking-panel" aria-labelledby="reservation">
          <h2 id="reservation" style={{ fontSize: 'var(--text-h5)' }}>
            Réservation
          </h2>
          <p className="price-line">{formatMoney(trip.price, trip.currencyCode)} par place</p>
          <p className="small">Prix fixé par le conducteur.</p>
          <p className="small">
            Commission de la plateforme : affichée avant la réservation (exemple de démonstration à {Math.round(DEMO_COMMISSION_RATE * 100)} %, soit {formatMoney(commission, trip.currencyCode)}).
          </p>
          <p className="small">Paiement sécurisé par Mobile Money, dans l’application.</p>
          <Link href="/telecharger" className="btn btn--primary">
            Réserver dans l’application
          </Link>
        </aside>
      </div>
    </div>
  );
}
