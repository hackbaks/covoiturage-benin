import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Linking, View } from 'react-native';
import { apiErrorMessage, documentUploadUrl, getDriverV2, registerDocument, uploadToPresigned } from '../../src/api';
import { documentTitle, isDocumentType, resetsReview, validateDeposit } from '../../src/driver/dossier';
import { PermissionDenied, pickDocument, type PickedDocument } from '../../src/driver/pick';
import { Banner, Body, Button, Card, PageTitle, Row, Screen, TextField } from '../../src/ui/kit';
import { InfoPanel, SectionTitle } from '../../src/ui/components';
import { QueryView } from '../../src/ui/QueryView';
import { cardRadius, space, useTheme } from '../../src/ui/theme';

/** B3 — Déposer une pièce. Paramètres de route : `type` (obligatoire) et `vehicleId` (pièce d'un véhicule). */
export default function PieceNew() {
  const t = useTheme();
  const qc = useQueryClient();
  const params = useLocalSearchParams<{ type?: string; vehicleId?: string }>();
  const type = isDocumentType(params.type) ? params.type : undefined;
  const vehicleId = params.vehicleId || undefined;
  const query = useQuery({ queryKey: ['driver', 'v2'], queryFn: getDriverV2 });
  const [file, setFile] = useState<PickedDocument | null>(null);
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);

  async function choose(source: 'camera' | 'library' | 'pdf') {
    setError(null);
    setDenied(false);
    try {
      const picked = await pickDocument(source);
      if (picked) setFile(picked);
    } catch (e) {
      if (e instanceof PermissionDenied) setDenied(true);
      setError(e instanceof Error && !('isAxiosError' in e) ? e.message : apiErrorMessage(e));
    }
  }

  async function send(expiryRequired: boolean) {
    const check = validateDeposit({ type, expiryInput: expiry, expiryRequired, file });
    if (check.error || !type || !file) return setError(check.error);
    setError(null);
    setBusy(true);
    try {
      const slot = await documentUploadUrl(file.mimeType);
      await uploadToPresigned(slot, file);
      await registerDocument({ type, storageKey: slot.key, expiresAt: check.expiresAt, vehicleId });
      await qc.invalidateQueries({ queryKey: ['driver'] });
      router.replace('/driver/pieces' as never);
    } catch (e) {
      setError(e instanceof Error && !('isAxiosError' in e) ? e.message : apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function confirmSend(expiryRequired: boolean, approved: boolean) {
    // Une pièce personnelle remet le dossier en examen : on prévient un conducteur déjà approuvé avant d'envoyer.
    if (approved && resetsReview(vehicleId)) {
      Alert.alert('Remettre le dossier en examen ?', 'Déposer une pièce personnelle remet ton dossier en examen. Tu ne pourras pas publier de trajet avant sa validation.', [
        { text: 'Annuler', style: 'cancel' },
        { text: 'Déposer', onPress: () => void send(expiryRequired) },
      ]);
      return;
    }
    void send(expiryRequired);
  }

  if (!type) {
    return (
      <Screen>
        <PageTitle eyebrow="Dossier conducteur">Déposer une pièce</PageTitle>
        <Banner>Type de pièce inconnu. Reviens à la liste de tes pièces.</Banner>
        <Button title="Mes pièces" variant="secondary" onPress={() => router.replace('/driver/pieces' as never)} />
      </Screen>
    );
  }

  return (
    <Screen>
      <PageTitle eyebrow="Dossier conducteur">Déposer une pièce</PageTitle>
      <QueryView query={query}>
        {(p) => {
          const expiryRequired = p.requiredDocuments.expiryRequired.includes(type);
          const vehicle = vehicleId ? p.vehicles.find((v) => v.id === vehicleId) : undefined;
          return (
            <>
              <Card>
                <SectionTitle title={documentTitle(type)} />
                {vehicle && <Body muted>{`${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`}</Body>}
              </Card>

              <SectionTitle title="Fichier" />
              <Body small muted>Photo nette et entière, en cours de validité. JPEG, PNG ou PDF, 5 Mo maximum.</Body>
              {file ? (
                <Card>
                  {file.mimeType !== 'application/pdf' && <Image accessibilityLabel="Aperçu de la pièce" source={{ uri: file.uri }} style={{ width: '100%', height: 180, borderRadius: cardRadius, backgroundColor: t.surfaceMuted }} resizeMode="contain" />}
                  <Body>{file.name}</Body>
                </Card>
              ) : null}
              <View style={{ gap: space.sm }}>
                <Button title="Prendre une photo" variant="secondary" onPress={() => void choose('camera')} />
                <Button title="Choisir dans la galerie" variant="secondary" onPress={() => void choose('library')} />
                <Button title="Choisir un PDF" variant="secondary" onPress={() => void choose('pdf')} />
              </View>
              {denied && (
                <InfoPanel icon="lock" title="Autorisation nécessaire">
                  <Row wrap>
                    <Body small muted>Autorise l’accès dans les réglages de ton téléphone, ou choisis un PDF.</Body>
                    <Button title="Ouvrir les réglages" variant="quiet" onPress={() => void Linking.openSettings()} />
                  </Row>
                </InfoPanel>
              )}

              <TextField
                label={expiryRequired ? 'Date d’expiration (JJ/MM/AAAA), obligatoire' : 'Date d’expiration (JJ/MM/AAAA), facultatif'}
                value={expiry}
                onChangeText={setExpiry}
                keyboardType="numbers-and-punctuation"
                placeholder="31/12/2027"
                hint={expiryRequired ? 'Cette pièce n’est acceptée qu’avec une date d’expiration.' : 'Nous te prévenons avant l’expiration.'}
              />
              {error && !denied && <Banner>{error}</Banner>}
              <Button title="Envoyer la pièce" onPress={() => confirmSend(expiryRequired, p.status === 'APPROVED')} loading={busy} />
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
