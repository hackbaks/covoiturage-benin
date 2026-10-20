import { BOOKING_MODE_HELP, BOOKING_MODE_LABEL, type BookingMode } from '../lib/booking-mode';
import { Badge, Body, Card, H2 } from '../ui/kit';
import { modeBadge } from './mode';

/** Section « Réservation » de la fiche trajet : explique ce qui se passe après avoir réservé. */
export function BookingModeSection({ mode }: { mode: BookingMode | null | undefined }) {
  const badge = modeBadge(mode);
  if (!mode || !badge) return null;
  return (
    <Card accessibilityLabel="Mode de réservation">
      <H2>Réservation</H2>
      <Badge text={BOOKING_MODE_LABEL[mode]} tone={badge.tone} />
      <Body>{BOOKING_MODE_HELP[mode]}</Body>
    </Card>
  );
}
