'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { VehicleThumb } from '@/components/ui/extras';
import { Badge, Body, H2, Row } from '@/components/ui/kit';
import type { SearchResult } from '@/lib/api-types';
import { formatRelativeDay, formatTime } from '@/lib/datetime';
import { getAvailableSeats } from '@/lib/endpoints-features';
import { compatibilityLabel, formatRating, formatXof } from '@/lib/format';
import { LIVE_REFRESH_MS, liveSeats, plural, totalFor } from '@/lib/trip-card';

/** Places restantes en direct (rafraîchies toutes les 20 s) ; repli sur la valeur du résultat de recherche. */
export function useLiveSeats(tripId: string, fallback: number) {
  const live = useQuery({ queryKey: ['seats', tripId], queryFn: () => getAvailableSeats(tripId), refetchInterval: LIVE_REFRESH_MS, staleTime: 5_000, retry: false });
  return liveSeats(live.data, fallback);
}

interface TripCardProps {
  r: SearchResult;
  /** Adresse du détail du trajet. */
  href: string;
  onWhy?: () => void;
  showWhy?: boolean;
}

/** Carte d'un trajet proposé (jumeau de TripCard du mobile) : bordure fine, angles carrés, aucune ombre. */
export function TripCard({ r, href, onWhy, showWhy }: TripCardProps) {
  const label = compatibilityLabel(r.score);
  const total = totalFor(r);
  const { seats, bookable } = useLiveSeats(r.tripId, r.seatsAvailable);
  const seatsRequested = r.seatsRequested ?? 1;
  const seatsText = `${seats} ${plural(seats, 'place restante', 'places restantes')}`;
  return (
    <article className="ui-card">
      <Link
        href={href}
        className="ui-tripcard"
        aria-label={`Trajet à ${formatTime(r.departureAt)} avec ${r.driver.firstName ?? 'un conducteur'}, ${total === null ? 'prix non indiqué' : formatXof(total)}, ${seatsText}`}
      >
        <Row wrap>
          <H2>{formatTime(r.departureAt)}</H2>
          <Body muted>{formatRelativeDay(r.departureAt)}</Body>
          <span className="ui-spacer" />
          <span className="ui-tripcard__price">
            <strong>{total === null ? '—' : formatXof(total)}</strong>
            <Body muted small>
              {seatsRequested > 1 ? `total pour ${seatsRequested} places` : 'par personne'}
            </Body>
          </span>
        </Row>
        <Body>
          {r.originLabel} → {r.destinationLabel}
        </Body>
        <Row>
          <VehicleThumb uri={r.vehicle?.photos?.[0]} brand={r.vehicle?.brand ?? '?'} size={56} />
          <span className="ui-stack">
            <Body>
              {r.driver.firstName ?? 'Conducteur'} · <span className="ui-body--muted ui-body--small">{formatRating(r.driver.rating, r.driver.ratingCount)}</span>
            </Body>
            {r.vehicle ? (
              <Body muted small>
                {r.vehicle.brand} {r.vehicle.model} · {r.vehicle.color}
              </Body>
            ) : null}
          </span>
        </Row>
        <Row wrap>
          {r.driver.verified ? <Badge text="Conducteur vérifié" tone="good" /> : null}
          {r.driver.identityVerified ? <Badge text="Identité vérifiée" tone="good" /> : null}
          {r.vehicle?.verified ? <Badge text="Véhicule vérifié" tone="good" /> : null}
        </Row>
        <Row wrap>
          <Badge text={bookable ? seatsText : 'Complet'} tone={bookable ? 'good' : 'bad'} />
          <Badge text={`${r.score} % · ${label.text}`} tone={label.tone === 'good' ? 'good' : label.tone === 'ok' ? 'warn' : 'neutral'} />
          <Body muted small>
            détour {r.detourMin} min
          </Body>
        </Row>
      </Link>
      {onWhy ? (
        <button type="button" className="ui-linkbutton" aria-expanded={!!showWhy} onClick={onWhy}>
          {showWhy ? 'Masquer' : 'Pourquoi ce trajet ?'}
        </button>
      ) : null}
      {showWhy ? (
        <div className="ui-stack">
          {r.factors.map((f) => (
            <Body key={f.code} small>
              • {f.label}
            </Body>
          ))}
          <Body small muted>
            Le pourcentage mesure la compatibilité avec ta recherche. Ce n’est pas une garantie que le trajet aura lieu.
          </Body>
        </div>
      ) : null}
    </article>
  );
}
