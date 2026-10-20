import { useQuery } from '@tanstack/react-query';
import { Pressable, View } from 'react-native';
import { getAvailableSeats } from '../api';
import type { SearchResultB } from '../api/stage8-passenger-b';
import type { SearchResult } from '../api/types';
import { formatRelativeDay, formatTime } from '../lib/datetime';
import { compatibilityLabel, formatRating } from '../lib/format';
import { formatMoney } from '../search/money';
import { modeBadge } from '../search/mode';
import { VehicleThumb } from './extras';
import { Badge, Body, Card, H2, Row } from './kit';
import { space, useTheme } from './theme';

const LIVE_REFRESH_MS = 20_000;

/** Prix affiché : total pour les places demandées (jamais « gratuit » inventé : 0 FCFA est un vrai prix). */
export function totalFor(r: Pick<SearchResult, 'fareXof' | 'totalFareXof' | 'seatsRequested'>): number | null {
  if (r.totalFareXof !== undefined && r.totalFareXof !== null) return r.totalFareXof;
  return r.fareXof === null ? null : r.fareXof * (r.seatsRequested ?? 1);
}

/** Places restantes en direct (rafraîchies toutes les 20 s) ; repli sur la valeur du résultat de recherche. */
export function useLiveSeats(tripId: string, fallback: number): { seats: number; bookable: boolean } {
  const live = useQuery({ queryKey: ['seats', tripId], queryFn: () => getAvailableSeats(tripId), refetchInterval: LIVE_REFRESH_MS, staleTime: 5_000, retry: false });
  return live.data ? { seats: live.data.seatsAvailable, bookable: live.data.bookable } : { seats: fallback, bookable: fallback > 0 };
}

/** Carte d'un trajet proposé : bordure fine, angles carrés, aucune ombre. */
export function TripCard({ r, onOpen, onWhy, showWhy }: { r: SearchResultB; onOpen: () => void; onWhy?: () => void; showWhy?: boolean }) {
  const t = useTheme();
  const label = compatibilityLabel(r.score);
  const total = totalFor(r);
  const { seats, bookable } = useLiveSeats(r.tripId, r.seatsAvailable);
  const seatsRequested = r.seatsRequested ?? 1;
  const mode = modeBadge(r.bookingMode);
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Trajet à ${formatTime(r.departureAt)} avec ${r.driver.firstName ?? 'un conducteur'}, ${total === null ? 'prix non indiqué' : formatMoney(total, r.currencyCode)}${mode ? `, ${mode.text}` : ''}, ${seats} place${seats > 1 ? 's' : ''} restante${seats > 1 ? 's' : ''}`}
        onPress={onOpen}
        style={{ gap: space.sm, minHeight: 48 }}
      >
        <Row wrap>
          <H2>{formatTime(r.departureAt)}</H2>
          <Body muted>{formatRelativeDay(r.departureAt)}</Body>
          <View style={{ flex: 1 }} />
          <View style={{ alignItems: 'flex-end' }}>
            <Body style={{ fontWeight: '700' }}>{total === null ? '—' : formatMoney(total, r.currencyCode)}</Body>
            <Body muted small>{seatsRequested > 1 ? `total pour ${seatsRequested} places` : 'par personne'}</Body>
          </View>
        </Row>
        <Body>{r.originLabel} → {r.destinationLabel}</Body>
        <Row gap={space.md}>
          <VehicleThumb uri={r.vehicle?.photos?.[0]} brand={r.vehicle?.brand ?? '?'} size={56} />
          <View style={{ flex: 1, gap: space.xs }}>
            <Body>{r.driver.firstName ?? 'Conducteur'} · <Body muted small>{formatRating(r.driver.rating, r.driver.ratingCount)}</Body></Body>
            {r.vehicle && <Body muted small>{r.vehicle.brand} {r.vehicle.model} · {r.vehicle.color}</Body>}
          </View>
        </Row>
        <Row wrap>
          {r.driver.verified && <Badge text="Conducteur vérifié" tone="good" />}
          {r.driver.identityVerified && <Badge text="Identité vérifiée" tone="good" />}
          {r.vehicle?.verified && <Badge text="Véhicule vérifié" tone="good" />}
        </Row>
        <Row wrap>
          <Badge text={bookable ? `${seats} place${seats > 1 ? 's' : ''} restante${seats > 1 ? 's' : ''}` : 'Complet'} tone={bookable ? 'good' : 'bad'} />
          <Badge text={`${r.score} % · ${label.text}`} tone={label.tone === 'good' ? 'good' : label.tone === 'ok' ? 'warn' : 'neutral'} />
          {mode && <Badge text={mode.text} tone={mode.tone} />}
          <Body muted small>détour {r.detourMin} min</Body>
        </Row>
      </Pressable>
      {onWhy && (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: !!showWhy }} onPress={onWhy} style={{ minHeight: 48, justifyContent: 'center' }}>
          <Body small style={{ color: t.primary, fontWeight: '600' }}>{showWhy ? 'Masquer' : 'Pourquoi ce trajet ?'}</Body>
        </Pressable>
      )}
      {showWhy && (
        <View style={{ gap: 6 }}>
          {r.factors.map((f) => <Body key={f.code} small>• {f.label}</Body>)}
          <Body small muted>Le pourcentage mesure la compatibilité avec ta recherche. Ce n’est pas une garantie que le trajet aura lieu.</Body>
        </View>
      )}
    </Card>
  );
}
