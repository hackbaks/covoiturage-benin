'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Chips, TextField } from '@/components/ui/controls';
import { Banner, Body, Card, H2 } from '@/components/ui/kit';
import type { Quote } from '@/lib/api-types';
import { createReservation } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { bookingDestination } from '@/lib/reserve';

interface ReserveCardProps {
  tripId: string;
  /** Places restantes en direct. */
  liveSeats: number;
  /** Places demandées à la recherche (`?places=`). */
  initialSeats: number;
  quote: Quote | undefined;
  /** Changement du nombre de places : le devis affiché suit. */
  onSeatsChange: (n: number) => void;
}

/** Réserver (jumeau de la carte « Réserver » du détail d'un trajet du mobile). */
export function ReserveCard({ tripId, liveSeats, initialSeats, quote, onSeatsChange }: ReserveCardProps) {
  const router = useRouter();
  const qc = useQueryClient();
  const [seats, setSeats] = useState(Math.min(initialSeats, Math.max(1, liveSeats)));
  const [pickup, setPickup] = useState('');
  const [error, setError] = useState<string | null>(null);

  const book = useMutation({
    mutationFn: () => createReservation({ tripId, seats, pickupLabel: pickup.trim() || undefined }),
    onSuccess: async (b) => {
      await qc.invalidateQueries({ queryKey: ['reservations'] });
      // Un trajet payant attend le paiement avant d'être transmis au conducteur.
      router.replace(bookingDestination(b));
    },
    onError: (e) => setError(errorMessage(e)),
  });

  return (
    <Card as="section">
      <H2>Réserver</H2>
      <Body>Nombre de places</Body>
      <Chips
        options={Array.from({ length: Math.min(4, liveSeats) }, (_, i) => ({ value: i + 1, label: String(i + 1) }))}
        value={seats}
        onChange={(n) => {
          setSeats(n);
          onSeatsChange(n);
        }}
        label="Nombre de places"
      />
      <TextField label="Où veux-tu être pris(e) en charge ? (facultatif)" value={pickup} onChange={(e) => setPickup(e.target.value)} placeholder="Carrefour, station…" maxLength={120} hint="Choisis un lieu public plutôt que ton domicile." />
      {error ? <Banner>{error}</Banner> : null}
      <Button
        title={quote?.paymentRequired ? 'Continuer vers le paiement' : 'Envoyer la demande'}
        onClick={() => {
          setError(null);
          book.mutate();
        }}
        loading={book.isPending}
      />
      <Body small muted>
        {quote?.paymentRequired
          ? 'Tu paies par Mobile Money à l’étape suivante. Le montant reste en sécurité tant que le trajet n’a pas eu lieu ; le conducteur répond ensuite à ta demande.'
          : 'Le conducteur a un délai pour répondre ; ta place n’est confirmée qu’à son acceptation.'}
      </Body>
    </Card>
  );
}
