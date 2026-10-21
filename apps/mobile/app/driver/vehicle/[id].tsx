import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, View } from 'react-native';
import { addVehiclePhotos, apiErrorMessage, DRIVER_VEHICLES_KEY, getDriverForVehicles, getVehicle, removeVehiclePhoto, updateVehicle, vehiclePhotoUploadUrl, vehicleVerification } from '../../../src/api';
import type { VehicleDetail } from '../../../src/api/types';
import { isLocalError, pickImage, uploadImage } from '../../../src/lib/files';
import { vehicleError } from '../../../src/lib/input';
import { VEHICLE_VERIFICATION_LABELS, vehicleTone } from '../../../src/lib/labels';
import { SectionTitle, StatusPill } from '../../../src/ui/components';
import { Badge, Banner, Body, Button, Card, Chips, PageTitle, Row, Screen, TextField } from '../../../src/ui/kit';
import { QueryView } from '../../../src/ui/QueryView';
import { cardRadius, space, useTheme } from '../../../src/ui/theme';
import { DocumentDeposit } from '../../../src/vehicles/DocumentDeposit';
import { DEFAULT_VEHICLE_REQUIREMENTS, VEHICLE_STATE_LABEL, VEHICLE_STATE_TONE } from '../../../src/vehicles/state';
import { buildVehicleViews } from '../../../src/vehicles/views';

export const MAX_PHOTOS = 5;

function Editor({ v, onChanged }: { v: VehicleDetail; onChanged: () => void }) {
  const t = useTheme();
  const verified = v.verified;
  const [brand, setBrand] = useState(v.brand);
  const [model, setModel] = useState(v.model);
  const [color, setColor] = useState(v.color);
  const [plate, setPlate] = useState(v.plate);
  const [seats, setSeats] = useState(v.seats);
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const identityChanged = brand.trim() !== v.brand || model.trim() !== v.model || color.trim() !== v.color;

  async function save() {
    const draft = { plate: plate.trim(), brand: brand.trim(), model: model.trim(), color: color.trim(), seats };
    const problem = vehicleError(draft);
    if (problem) return setMessage({ tone: 'bad', text: problem });
    setBusy(true);
    setMessage(null);
    try {
      await updateVehicle(v.id, { brand: draft.brand, model: draft.model, color: draft.color, seats, ...(verified ? {} : { plate: draft.plate }) });
      setMessage({ tone: 'good', text: identityChanged && verified ? 'Enregistré. Le véhicule repasse en attente de vérification.' : 'Véhicule enregistré.' });
      onChanged();
    } catch (e) {
      setMessage({ tone: 'bad', text: apiErrorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  async function addPhoto(source: 'camera' | 'library') {
    setBusy(true);
    setMessage(null);
    try {
      const file = await pickImage(source);
      if (!file) return;
      const key = await uploadImage(file, (c) => vehiclePhotoUploadUrl(v.id, c));
      await addVehiclePhotos(v.id, [key]);
      onChanged();
    } catch (e) {
      setMessage({ tone: 'bad', text: isLocalError(e) ? e.message : apiErrorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  function choosePhoto() {
    Alert.alert('Photo du véhicule', 'Montre la couleur, la marque et la plaque.', [
      { text: 'Prendre une photo', onPress: () => void addPhoto('camera') },
      { text: 'Choisir une image', onPress: () => void addPhoto('library') },
      { text: 'Annuler', style: 'cancel' },
    ]);
  }

  async function remove(photoId: string) {
    try {
      await removeVehiclePhoto(v.id, photoId);
      onChanged();
    } catch (e) {
      setMessage({ tone: 'bad', text: apiErrorMessage(e) });
    }
  }

  return (
    <>
      <Row wrap>
        <Badge text={VEHICLE_VERIFICATION_LABELS[v.verification ?? 'PENDING']} tone={vehicleTone(v.verification ?? 'PENDING')} />
      </Row>
      {v.verification === 'REJECTED' && v.rejectionReason && <Banner>{v.rejectionReason}</Banner>}

      <SectionTitle title={`Photos (${v.photos.length}/${MAX_PHOTOS})`} />
      <Body small muted>Ajoute 1 à {MAX_PHOTOS} photos récentes : les passagers reconnaissent ainsi ton véhicule au départ.</Body>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {v.photos.map((p, i) => (
          <View key={p.id} style={{ gap: space.xs }}>
            <Image source={{ uri: p.url }} accessibilityLabel={`Photo ${i + 1} du véhicule`} style={{ width: 104, height: 80, borderWidth: 1, borderColor: t.border, borderRadius: cardRadius }} />
            <Button title="Retirer" variant="quiet" accessibilityLabel={`Retirer la photo ${i + 1}`} onPress={() => void remove(p.id)} />
          </View>
        ))}
      </View>
      {v.photos.length < MAX_PHOTOS && <Button title="Ajouter une photo" variant="secondary" onPress={choosePhoto} disabled={busy} />}

      <Card>
        <SectionTitle title="Informations" />
        <TextField label="Plaque d’immatriculation" value={plate} onChangeText={setPlate} autoCapitalize="characters" maxLength={15} editable={!verified} hint={verified ? 'La plaque d’un véhicule vérifié ne peut plus être modifiée : enregistre un nouveau véhicule.' : undefined} />
        <TextField label="Marque" value={brand} onChangeText={setBrand} maxLength={40} />
        <TextField label="Modèle" value={model} onChangeText={setModel} maxLength={40} />
        <TextField label="Couleur" value={color} onChangeText={setColor} maxLength={30} />
        <Body>Places passagers (sans le conducteur)</Body>
        <Chips options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} value={seats} onChange={setSeats} label="Places passagers" />
        {verified && identityChanged && <Banner tone="warn">Changer la marque, le modèle ou la couleur remet le véhicule en attente de vérification.</Banner>}
        {message && <Banner tone={message.tone}>{message.text}</Banner>}
        <Button title="Enregistrer" onPress={save} loading={busy} />
      </Card>
    </>
  );
}

/** État du véhicule et pièces à corriger : chaque pièce à déposer a son formulaire. */
function VehicleFixes({ vehicleId, onChanged }: { vehicleId: string; onChanged: () => void }) {
  const driver = useQuery({ queryKey: DRIVER_VEHICLES_KEY, queryFn: getDriverForVehicles });
  if (!driver.data) return null;
  const view = buildVehicleViews(driver.data).find((x) => x.vehicle.id === vehicleId);
  if (!view) return null;
  const req = driver.data.requiredDocuments ?? DEFAULT_VEHICLE_REQUIREMENTS;
  return (
    <>
      <StatusPill text={VEHICLE_STATE_LABEL[view.state]} tone={VEHICLE_STATE_TONE[view.state]} dot />
      {view.state === 'BLOCKED' && <Banner>{view.vehicle.verification === 'REJECTED' ? 'Ce véhicule a été refusé.' : 'Ton compte conducteur est bloqué : ce véhicule ne peut pas servir à publier.'}</Banner>}
      {view.state === 'INACTIVE' && <Banner tone="warn">Ce véhicule est désactivé : réactive-le pour publier un trajet.</Banner>}
      {view.issues.length > 0 && <SectionTitle title="À corriger" count={view.issues.length} />}
      {view.issues.map((issue) =>
        issue.needsUpload ? (
          <View key={issue.type} style={{ gap: space.xs }}>
            <Banner tone={issue.kind === 'EXPIRED' ? 'bad' : 'warn'}>{`${issue.label} ${issue.problem}`}</Banner>
            <DocumentDeposit vehicleId={vehicleId} issue={issue} expiryRequired={req.expiryRequired.includes(issue.type)} onDone={onChanged} />
          </View>
        ) : (
          <Banner key={issue.type} tone="warn">{`${issue.label} ${issue.problem}. ${issue.fix}`}</Banner>
        ),
      )}
    </>
  );
}

/** Détail et modification d'un véhicule : photos (1 à 5), statut de vérification, plaque figée une fois vérifié. */
export default function VehicleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['vehicle', id], queryFn: () => getVehicle(id) });
  const status = useQuery({ queryKey: ['vehicle-verification', id], queryFn: () => vehicleVerification(id), retry: false });
  const changed = () => {
    void qc.invalidateQueries({ queryKey: ['vehicle', id] });
    void qc.invalidateQueries({ queryKey: ['vehicle-verification', id] });
    void qc.invalidateQueries({ queryKey: ['vehicles'] });
    void qc.invalidateQueries({ queryKey: ['driver'] });
  };
  return (
    <Screen>
      <QueryView query={query}>
        {(v) => (
          <>
            <PageTitle eyebrow="Véhicule">{v.brand} {v.model}</PageTitle>
            <VehicleFixes vehicleId={v.id} onChanged={changed} />
            {status.data && status.data.photoCount === 0 && <Banner tone="warn">Ajoute au moins une photo pour faciliter la vérification.</Banner>}
            <Editor key={`${v.verification}-${v.photos.length}`} v={v} onChanged={changed} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}
