import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, createReview, httpStatus } from '../../src/api';
import { Banner, Body, Button, Chips, H1, H2, Screen, TextField } from '../../src/ui/kit';

const STARS = [1, 2, 3, 4, 5].map((n) => ({ value: n, label: `${n} ★` }));

function Rating({ title, value, onChange }: { title: string; value: number; onChange: (n: number) => void }) {
  return (
    <>
      <Body>{title}</Body>
      <Chips options={STARS} value={value} onChange={onChange} label={title} />
    </>
  );
}

export default function Review() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const qc = useQueryClient();
  const [rating, setRating] = useState(0);
  const [punctuality, setPunctuality] = useState(0);
  const [respect, setRespect] = useState(0);
  const [communication, setCommunication] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!rating) return setError('Choisis une note globale.');
    setBusy(true);
    setError(null);
    try {
      await createReview(bookingId, {
        rating,
        punctuality: punctuality || undefined,
        respect: respect || undefined,
        communication: communication || undefined,
        comment: comment.trim() || undefined,
      });
      await qc.invalidateQueries({ queryKey: ['bookings'] });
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
      <Rating title="Note globale" value={rating} onChange={setRating} />
      <H2>Détails (facultatif)</H2>
      <Rating title="Ponctualité" value={punctuality} onChange={setPunctuality} />
      <Rating title="Respect" value={respect} onChange={setRespect} />
      <Rating title="Communication" value={communication} onChange={setCommunication} />
      <TextField label="Commentaire (facultatif)" value={comment} onChangeText={setComment} multiline maxLength={500} hint="Reste factuel et poli. Ne mets ni numéro de téléphone ni adresse." />
      {error && <Banner>{error}</Banner>}
      <Button title="Envoyer mon avis" onPress={submit} loading={busy} />
    </Screen>
  );
}
