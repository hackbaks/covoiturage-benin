'use client';

import { KeyValue, PhotoGallery } from '@/components/ui/extras';
import { ButtonLink } from '@/components/ui/controls';
import { Badge, Body, Card, H2, Row } from '@/components/ui/kit';
import type { Quote, SearchResult, Trip } from '@/lib/api-types';
import { formatRating, formatXof } from '@/lib/format';
import { preferenceLabels } from '@/lib/labels';
import { describeCancellationPolicy } from '@/lib/money';

/** Prix, commission et total : le passager voit tout avant de réserver (devis `GET /bookings/quote`). */
export function QuoteBlock({ quote, loading }: { quote: Quote | undefined; loading: boolean }) {
  if (!quote) {
    return (
      <Card as="section">
        <H2>Prix</H2>
        <Body muted>{loading ? 'Calcul du prix…' : 'Le prix détaillé n’est pas disponible pour le moment.'}</Body>
      </Card>
    );
  }
  const passengerFee = quote.commission.chargedTo === 'PASSENGER';
  return (
    <Card as="section">
      <H2>Prix</H2>
      <KeyValue label={`${formatXof(quote.priceXof)} × ${quote.seats} place${quote.seats > 1 ? 's' : ''}`} value={formatXof(quote.subtotalXof)} />
      {passengerFee && quote.commissionXof > 0 ? <KeyValue label="Commission de la plateforme" value={formatXof(quote.commissionXof)} /> : null}
      <KeyValue strong label="Total à payer" value={formatXof(quote.passengerPaysXof)} />
      {!passengerFee && quote.commissionXof > 0 ? (
        <Body muted small>
          La commission de la plateforme est prélevée sur la part du conducteur : elle n’augmente pas ton total.
        </Body>
      ) : null}
      {!quote.paymentRequired ? (
        <Body muted small>
          {quote.priceXof === 0 ? 'Trajet gratuit : aucun paiement.' : 'Le paiement dans l’application n’est pas activé : le règlement se fait avec le conducteur.'}
        </Body>
      ) : null}
    </Card>
  );
}

/** Véhicule : photos, badge de vérification, plaque (affichée seulement quand l'API la fournit). */
export function VehicleBlock({ vehicle }: { vehicle: Trip['vehicle'] }) {
  if (!vehicle) return null;
  return (
    <Card as="section">
      <H2>Véhicule</H2>
      <PhotoGallery photos={vehicle.photos ?? []} label="Photos du véhicule" />
      <Row wrap>
        <Body>
          {vehicle.brand} {vehicle.model} · {vehicle.color}
        </Body>
        {vehicle.verified ? <Badge text="Véhicule vérifié" tone="good" /> : null}
      </Row>
      {(vehicle.photos?.length ?? 0) === 0 ? (
        <Body muted small>
          Le conducteur n’a pas encore ajouté de photo.
        </Body>
      ) : null}
      {vehicle.plate ? <Body>Plaque : {vehicle.plate}</Body> : <Body small muted>La plaque s’affiche après acceptation de ta demande.</Body>}
    </Card>
  );
}

export interface DriverSummary {
  rating: number | null | undefined;
  ratingCount: number;
  completedTrips?: number;
  comments: { comment: string | null }[];
}

/** Conducteur : note, badges, avis récents. `reviewsHref` : lien « Voir les avis » (absent tant que l'écran des avis n'existe pas). */
export function DriverBlock({ trip, summary, reviewsHref }: { trip: Trip; summary: DriverSummary; reviewsHref?: string }) {
  const d = trip.driver;
  return (
    <Card as="section">
      <H2>Conducteur</H2>
      <Row wrap>
        <Body>{d?.firstName ?? 'Conducteur'}</Body>
        {d?.verified ? <Badge text="Dossier vérifié" tone="good" /> : null}
        {d?.identityVerified ? <Badge text="Identité vérifiée" tone="good" /> : null}
      </Row>
      <Body muted small>
        {formatRating(summary.rating, summary.ratingCount)}
      </Body>
      {summary.completedTrips !== undefined ? (
        <Body muted small>
          {summary.completedTrips} trajet(s) effectué(s) comme conducteur
        </Body>
      ) : null}
      {summary.comments
        .filter((c) => c.comment)
        .slice(0, 3)
        .map((c, i) => (
          <Body key={i} small>
            « {c.comment} »
          </Body>
        ))}
      {d && reviewsHref ? <ButtonLink href={reviewsHref} title="Voir les avis" variant="quiet" /> : null}
    </Card>
  );
}

/** Compatibilité explicable : disponible quand le trajet a été trouvé par une recherche. */
export function CompatibilityBlock({ hint }: { hint: SearchResult | undefined }) {
  if (!hint) return null;
  return (
    <Card as="section">
      <H2>Pourquoi ce trajet ?</H2>
      <Badge text={`${hint.score} % de compatibilité`} tone={hint.score >= 85 ? 'good' : hint.score >= 70 ? 'warn' : 'neutral'} />
      {hint.factors.map((f) => (
        <Body key={f.code} small>
          • {f.label}
        </Body>
      ))}
      <Body small muted>
        Ce score aide à comparer, il ne mesure ni la sécurité ni la fiabilité du conducteur.
      </Body>
    </Card>
  );
}

export function PoliciesBlock({ quote, trip }: { quote: Quote | undefined; trip: Trip }) {
  const prefs = preferenceLabels(trip.preferences);
  const waypoints = (trip.waypoints ?? []).filter((w) => !w.isMeetingPoint);
  return (
    <>
      {prefs.length > 0 || waypoints.length > 0 ? (
        <Card as="section">
          <H2>À savoir</H2>
          {prefs.length > 0 ? (
            <Row wrap>
              {prefs.map((p) => (
                <Badge key={p} text={p} tone="neutral" />
              ))}
            </Row>
          ) : null}
          {waypoints.length > 0 ? <Body small>Étapes : {waypoints.map((w) => w.label).join(' → ')}</Body> : null}
        </Card>
      ) : null}
      {quote && quote.paymentRequired ? (
        <Card as="section">
          <H2>Politique d’annulation</H2>
          {describeCancellationPolicy(quote.cancellationPolicy).map((l) => (
            <Body key={l} small>
              • {l}
            </Body>
          ))}
          <Body small muted>
            La pénalité ne s’applique qu’à une réservation déjà acceptée par le conducteur.
          </Body>
        </Card>
      ) : null}
    </>
  );
}
