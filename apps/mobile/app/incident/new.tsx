import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import { apiErrorMessage, createIncident, incidentUploadUrl } from '../../src/api';
import type { IncidentCategory, IncidentSeverity } from '../../src/api/types';
import { isLocalError, pickImage, uploadImage } from '../../src/lib/files';
import { INCIDENT_CATEGORIES, INCIDENT_SEVERITIES } from '../../src/lib/labels';
import { Banner, Body, Button, Chips, H1, Screen, TextField } from '../../src/ui/kit';
import { withUuidParams } from '../../src/ui/InvalidLink';

export const MIN_DESCRIPTION = 10;
export const MAX_ATTACHMENTS = 3;

/** Signaler un incident depuis un trajet confirmé : catégorie, gravité, description et pièces jointes. */
function NewIncident() {
  const params = useLocalSearchParams<{ bookingId?: string; tripId?: string; category?: string }>();
  const qc = useQueryClient();
  const [category, setCategory] = useState<IncidentCategory>(INCIDENT_CATEGORIES.some((c) => c.value === params.category) ? (params.category as IncidentCategory) : 'OTHER');
  const [severity, setSeverity] = useState<IncidentSeverity>('MEDIUM');
  const [description, setDescription] = useState('');
  const [attachments, setAttachments] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function attach(source: 'camera' | 'library') {
    setError(null);
    setBusy(true);
    try {
      const file = await pickImage(source);
      if (!file) return;
      const key = await uploadImage(file, (t) => incidentUploadUrl(t));
      setAttachments((cur) => [...cur, key]);
    } catch (e) {
      setError(isLocalError(e) ? e.message : apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function chooseAttachment() {
    Alert.alert('Ajouter une preuve', 'Comment veux-tu l’ajouter ?', [
      { text: 'Prendre une photo', onPress: () => void attach('camera') },
      { text: 'Choisir une image', onPress: () => void attach('library') },
      { text: 'Annuler', style: 'cancel' },
    ]);
  }

  async function submit() {
    if (description.trim().length < MIN_DESCRIPTION) return setError(`Décris ce qui s’est passé (au moins ${MIN_DESCRIPTION} caractères).`);
    setBusy(true);
    setError(null);
    try {
      const incident = await createIncident({
        category, severity, description: description.trim(), bookingId: params.bookingId, tripId: params.tripId, attachments: attachments.length ? attachments : undefined,
      });
      void qc.invalidateQueries({ queryKey: ['incidents'] });
      router.replace({ pathname: '/incident/[id]', params: { id: incident.id } });
    } catch (e) {
      setError(apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <H1>Signaler un incident</H1>
      <Banner tone="warn">En cas de danger immédiat, appelle toi-même les secours : ce formulaire n’envoie pas d’aide sur place.</Banner>
      <Body>Catégorie</Body>
      <Chips options={INCIDENT_CATEGORIES} value={category} onChange={setCategory} label="Catégorie" />
      <Body>Gravité</Body>
      <Chips options={INCIDENT_SEVERITIES} value={severity} onChange={setSeverity} label="Gravité" />
      <TextField label="Description" value={description} onChangeText={setDescription} multiline maxLength={2000} hint="Explique ce qui s’est passé, avec des faits (lieu, heure, personnes)." />
      <Body>Pièces jointes (facultatif, {MAX_ATTACHMENTS} au plus)</Body>
      {attachments.length > 0 && <Body muted small>{attachments.length} photo(s) ajoutée(s)</Body>}
      {attachments.length < MAX_ATTACHMENTS && <Button title="Ajouter une photo" variant="secondary" onPress={chooseAttachment} disabled={busy} />}
      {error && <Banner>{error}</Banner>}
      <Button title="Envoyer le signalement" onPress={submit} loading={busy} />
    </Screen>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(NewIncident, [], ['bookingId', 'tripId']);
