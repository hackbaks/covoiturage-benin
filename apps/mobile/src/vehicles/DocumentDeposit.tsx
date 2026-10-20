import { useState } from 'react';
import { Alert } from 'react-native';
import { apiErrorMessage } from '../api';
import { isLocalError, pickImage, type PickedImage } from '../lib/files';
import { Banner, Body, Button, Card, H2, TextField } from '../ui/kit';
import { depositVehicleDocument, expiryError, parseExpiry } from './documents';
import type { VehicleIssue } from './state';

/** Demande « appareil photo ou galerie », puis renvoie l'image choisie (ou une erreur lisible si la permission est refusée). */
export function askImage(title: string, message: string, onPicked: (file: PickedImage) => void, onError: (message: string) => void): void {
  const pick = async (source: 'camera' | 'library') => {
    try {
      const file = await pickImage(source);
      if (file) onPicked(file);
    } catch (e) {
      onError(isLocalError(e) ? e.message : apiErrorMessage(e));
    }
  };
  Alert.alert(title, message, [
    { text: 'Prendre une photo', onPress: () => void pick('camera') },
    { text: 'Choisir une image', onPress: () => void pick('library') },
    { text: 'Annuler', style: 'cancel' },
  ]);
}

/** Dépôt d'une pièce d'un véhicule (carte grise, assurance…) pour corriger un problème. */
export function DocumentDeposit({ vehicleId, issue, expiryRequired, onDone }: { vehicleId: string; issue: VehicleIssue; expiryRequired: boolean; onDone: () => void }) {
  const [file, setFile] = useState<PickedImage | null>(null);
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send() {
    if (!file) return setError('Choisis d’abord la photo de la pièce.');
    const problem = expiryError(expiry, expiryRequired);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await depositVehicleDocument({ vehicleId, type: issue.type, file, expiresAt: parseExpiry(expiry) ?? undefined });
      setFile(null);
      setExpiry('');
      onDone();
    } catch (e) {
      setError(isLocalError(e) ? e.message : apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <H2>{issue.label}</H2>
      <Body small muted>{issue.fix}</Body>
      <Button
        title={file ? 'Changer la photo' : 'Choisir la photo'}
        variant="secondary"
        disabled={busy}
        onPress={() => askImage(issue.label, 'Cadre la pièce en entier, lisible.', setFile, setError)}
      />
      {file && <Body small>Photo choisie : {file.name}</Body>}
      <TextField
        label={expiryRequired ? 'Date d’expiration (obligatoire)' : 'Date d’expiration (si la pièce en a une)'}
        value={expiry}
        onChangeText={setExpiry}
        placeholder="JJ/MM/AAAA"
        keyboardType="numbers-and-punctuation"
        maxLength={10}
      />
      {error && <Banner>{error}</Banner>}
      <Button title="Envoyer la pièce" onPress={send} loading={busy} />
    </Card>
  );
}
