import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, httpStatus, rateBooking, reservationDetail } from '../../src/api';
import type { TripReviewInput } from '../../src/api/types';
import { useAuth } from '../../src/auth/store';
import { Banner, Body, Button, Chips, H1, H2, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { withUuidParams } from '../../src/ui/InvalidLink';

const STARS = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n} ★` }));

type Criterion = 'punctuality' | 'respect' | 'commitment' | 'communication' | 'tripQuality' | 'driving';

/** Critères de FEATURES.md § 4.1 ; la conduite n'est évaluée que par un passager. */
export function criteriaFor(isDriver: boolean): { key: Criterion; label: string }[] {
  const base: { key: Criterion; label: string }[] = [
    { key: 'punctuality', label: 'Ponctualité' },
    { key: 'respect', label: 'Comportement' },
    { key: 'commitment', label: 'Respect des engagements' },
    { key: 'communication', label: 'Communication' },
    { key: 'tripQuality', label: 'Qualité du trajet' },
  ];
  return isDriver ? base : [...base, { key: 'driving', label: 'Conduite' }];
}

function Rating({ title, value, onChange }: { title: string; value: number; onChange: (n: number) => void }) {
  return (
    <>
      <Body>{title}</Body>
      <Chips options={STARS} value={value} onChange={onChange} label={title} />
    </>
  );
}

function Review() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const qc = useQueryClient();
  const me = useAuth((s) => s.user);
  const booking = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) });
  const [rating, setRating] = useState(0);
  const [scores, setScores] = useState<Partial<Record<Criterion, number>>>({});
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!rating) return setError('Choisis une note globale.');
    setBusy(true);
    setError(null);
    try {
      const input: TripReviewInput = { rating, ...scores, comment: comment.trim() || undefined };
      await rateBooking(bookingId, input);
      await Promise.all([qc.invalidateQueries({ queryKey: ['reservation', bookingId] }), qc.invalidateQueries({ queryKey: ['reservations'] })]);
      setDone(true);
    } catch (e) {
      setError(httpStatus(e) === 409 ? apiErrorMessage(e, 'Tu as déjà évalué ce trajet.') : apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Screen>
        <H1>Merci !</H1>
        <Body>Ton avis aide les autres membres. Un commentaire n’est publié qu’après vérification par l’équipe.</Body>
        <Button title="Fermer" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <H1>Comment s’est passé le trajet ?</H1>
      <QueryView query={booking}>
        {(b) => (
          <>
            <Body muted>{b.trip.originLabel} → {b.trip.destinationLabel}</Body>
            <Rating title="Note globale" value={rating} onChange={setRating} />
            <H2>Détails (facultatif)</H2>
            {criteriaFor(b.driver.id === me?.id).map((c) => (
              <Rating key={c.key} title={c.label} value={scores[c.key] ?? 0} onChange={(n) => setScores((s) => ({ ...s, [c.key]: n }))} />
            ))}
            <TextField label="Commentaire (facultatif)" value={comment} onChangeText={setComment} multiline maxLength={500} hint="Reste factuel et poli. Ne mets ni numéro de téléphone ni adresse." />
            {error && <Banner>{error}</Banner>}
            <Button title="Envoyer mon avis" onPress={submit} loading={busy} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(Review, ['bookingId'], []);
