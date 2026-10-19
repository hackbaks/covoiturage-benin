import { router, useLocalSearchParams } from 'expo-router';
import { Alert } from 'react-native';
import { useState } from 'react';
import { apiErrorMessage, blockUser, createReport } from '../src/api';
import { Banner, Body, Button, Chips, H1, Screen, TextField } from '../src/ui/kit';
import { withUuidParams } from '../src/ui/InvalidLink';

const REASONS = [
  { value: 'SAFETY', label: 'Sécurité' },
  { value: 'DANGEROUS_DRIVING', label: 'Conduite dangereuse' },
  { value: 'HARASSMENT', label: 'Harcèlement' },
  { value: 'OVERCHARGING', label: 'Participation excessive' },
  { value: 'NO_SHOW', label: 'Absence' },
  { value: 'FRAUD', label: 'Fraude' },
  { value: 'OTHER', label: 'Autre' },
];

function Report() {
  const { bookingId, tripId, targetId } = useLocalSearchParams<{ bookingId?: string; tripId?: string; targetId?: string }>();
  const [reason, setReason] = useState('SAFETY');
  const [details, setDetails] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      await createReport({ reason, bookingId, tripId, targetId: bookingId || tripId ? undefined : targetId, details: details.trim() || undefined });
      setSent(true);
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function block() {
    if (!targetId) return;
    Alert.alert('Bloquer cette personne ?', 'Vos réservations à venir ensemble seront annulées et vous ne pourrez plus échanger. La personne n’est pas prévenue du blocage.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Bloquer',
        style: 'destructive',
        onPress: () => blockUser(targetId).then((r) => Alert.alert('Personne bloquée', r.cancelledBookings ? `${r.cancelledBookings} réservation(s) annulée(s).` : 'Terminé.', [{ text: 'OK', onPress: () => router.dismissAll() }]), (e) => setError(apiErrorMessage(e))),
      },
    ]);
  }

  if (sent) {
    return (
      <Screen>
        <H1>Signalement envoyé</H1>
        <Body>Merci. L’équipe de modération va l’examiner. Si tu es en danger, appelle les secours.</Body>
        {targetId && <Button title="Bloquer cette personne" variant="danger" onPress={block} />}
        <Button title="Fermer" variant="secondary" onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <H1>Que s’est-il passé ?</H1>
      <Chips options={REASONS} value={reason} onChange={setReason} label="Motif" />
      <TextField label="Détails (facultatif)" value={details} onChangeText={setDetails} multiline maxLength={1000} hint="Explique ce qui s’est passé, avec des faits." />
      {error && <Banner>{error}</Banner>}
      <Button title="Envoyer le signalement" onPress={submit} loading={busy} />
      {targetId && <Button title="Bloquer cette personne" variant="danger" onPress={block} />}
    </Screen>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(Report, [], ['bookingId', 'tripId', 'targetId']);
