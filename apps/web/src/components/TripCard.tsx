import Link from 'next/link';
import { DEMO_LABEL, type DemoTrip } from '@/data/demo-trips';
import { bookingModeLabel, formatMoney } from '@/lib/stage8-format';

/** Mention obligatoire sur tout contenu fictif. */
export function DemoBadge() {
  return <span className="badge">{DEMO_LABEL}</span>;
}

export function seatsLabel(seats: number): string {
  return seats > 1 ? `${seats} places disponibles` : '1 place disponible';
}

/** Pastille du mode de réservation : un libellé, jamais une couleur seule. */
export function BookingModeBadge({ mode }: { mode: string }) {
  return <span className={`badge${mode === 'AUTOMATIC' ? ' badge--success' : ''}`}>{bookingModeLabel(mode)}</span>;
}

/** Carte de trajet : prix fixé par le conducteur, conducteur et véhicule vérifiés (données fictives). */
export function TripCard({ trip, headingLevel = 3 }: { trip: DemoTrip; headingLevel?: 2 | 3 }) {
  const Heading = `h${headingLevel}` as 'h2' | 'h3';
  return (
    <article className="card trip-card">
      <div className="trip-card__top">
        <span>
          <DemoBadge /> <BookingModeBadge mode={trip.bookingMode} />
        </span>
        <p className="trip-card__price" aria-label={`Prix par place fixé par le conducteur : ${formatMoney(trip.price, trip.currencyCode)}`}>
          {formatMoney(trip.price, trip.currencyCode)}
        </p>
      </div>
      <Heading className="trip-card__title">
        {trip.from} → {trip.to}
      </Heading>
      <p className="muted">
        Départ à {trip.departureTime} · environ {trip.durationMinutes} min · {seatsLabel(trip.seats)}
      </p>
      <p className="small">
        {trip.driverLabel} · identité et véhicule vérifiés · note {trip.rating.toFixed(1)} sur 5 ({trip.ratingCount} avis)
      </p>
      <p>
        <Link href={`/trajets/${trip.id}`}>
          Voir le détail du trajet {trip.from} vers {trip.to} de {trip.departureTime}
        </Link>
      </p>
    </article>
  );
}
