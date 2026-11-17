'use client';

import { useQuery } from '@tanstack/react-query';
import { Bell, CirclePlus, Search } from 'lucide-react';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/controls';
import { DemoBanner } from '@/components/ui/extras';
import { Badge, Body, Card, H1, H2, Row, Screen } from '@/components/ui/kit';
import { useCountdown } from '@/components/ui/useCountdown';
import { nextPaymentDue } from '@/lib/bookings';
import { formatCountdown } from '@/lib/countdown';
import { formatDateTime } from '@/lib/datetime';
import { reservationHistory } from '@/lib/endpoints-features';
import { listNotifications } from '@/lib/endpoints-pending';
import { BOOKING_LABELS, bookingTone, displayName } from '@/lib/format';
import { nextTrip } from '@/lib/home';
import { useDriver, useMe } from '@/lib/queries';

/** Accueil (jumeau de app/(tabs)/index.tsx du mobile) : recherche, « J'ai une place », paiement en attente, prochain trajet, dossier conducteur. */
export function HomeView() {
  const user = useMe().data;
  const bookings = useQuery({ queryKey: ['reservations'], queryFn: () => reservationHistory({ take: 50 }) });
  const notifications = useQuery({ queryKey: ['notifications'], queryFn: listNotifications, retry: false });
  const driver = useDriver();
  const unread = (notifications.data ?? []).filter((n) => n.readAt === null && n.archivedAt === null).length;
  const items = bookings.data?.items ?? [];
  const due = nextPaymentDue(items);
  const dueMs = useCountdown(due?.expiresAt);
  const next = nextTrip(items);
  const isDriver = !!driver.data;

  return (
    <Screen>
      <DemoBanner />
      <Row wrap>
        <H1>Bonjour {displayName(user, '')}</H1>
        <Link href="/app/notifications" className="ui-iconbutton" aria-label={unread > 0 ? `Notifications, ${unread} non lue${unread > 1 ? 's' : ''}` : 'Notifications'}>
          <Bell size={22} strokeWidth={1.75} aria-hidden="true" />
          {unread > 0 ? <span className="ui-iconbutton__badge" aria-hidden="true">{unread > 9 ? '9+' : unread}</span> : null}
        </Link>
      </Row>
      <Body muted>Tu vas quelque part ? Ne fais pas forcément le trajet seul.</Body>

      <ButtonLink href="/app/recherche" title="Je cherche une place" icon={Search} />
      <ButtonLink href={isDriver ? '/app/conduire/trajets/nouveau' : '/app/conduire/candidature'} title="J’ai une place" variant="secondary" icon={CirclePlus} />

      {due && dueMs !== null && dueMs > 0 ? (
        <Card as="section">
          <Link href={`/app/paiement/${due.id}`} className="ui-tripcard" aria-label="Payer ma réservation">
            <Badge text="Paiement en attente" tone="warn" />
            <Body>Il te reste {formatCountdown(dueMs)} pour payer ta réservation.</Body>
          </Link>
        </Card>
      ) : null}

      {next ? (
        <>
          <H2>Prochain trajet</H2>
          <Card as="section">
            <Link href={`/app/reservation/${next.id}`} className="ui-tripcard" aria-label="Ouvrir ma prochaine réservation">
              <Row wrap>
                <Badge text={BOOKING_LABELS[next.status]} tone={bookingTone(next.status)} />
              </Row>
              <Body>
                {next.trip.originLabel} → {next.trip.destinationLabel}
              </Body>
              <Body muted>
                {formatDateTime(next.trip.departureAt)} · avec {displayName(next.driver, 'le conducteur')}
              </Body>
            </Link>
          </Card>
        </>
      ) : null}

      {driver.data && !driver.data.eligibility.eligible ? (
        <Card as="section">
          <Link href="/app/conduire" className="ui-tripcard" aria-label="Voir l’état de mon dossier conducteur">
            <H2>Dossier conducteur</H2>
            <Body muted>{driver.data.eligibility.reasons[0] ?? 'Dossier en cours de traitement.'}</Body>
          </Link>
        </Card>
      ) : null}
    </Screen>
  );
}
