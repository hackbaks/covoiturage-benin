'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { VehicleFields, type VehicleValues } from '@/components/driver/VehicleFields';
import { Button } from '@/components/ui/controls';
import { FilePicker } from '@/components/ui/FilePicker';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, H1, H2, Row, Screen } from '@/components/ui/kit';
import type { VehicleDetail as VehicleDetailData } from '@/lib/api-types';
import { addVehiclePhotos, getVehicle, removeVehiclePhoto, updateVehicle, vehiclePhotoUploadUrl, vehicleVerification } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { vehicleError } from '@/lib/input';
import { VEHICLE_VERIFICATION_LABELS, vehicleTone } from '@/lib/labels';
import { IMAGE_TYPES, isLocalError, uploadFile } from '@/lib/upload';

export const MAX_PHOTOS = 5;

function Editor({ v, onChanged }: { v: VehicleDetailData; onChanged: () => void }) {
  const verified = v.verified;
  const [values, setValues] = useState<VehicleValues>({ plate: v.plate, brand: v.brand, model: v.model, color: v.color, seats: v.seats });
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const identityChanged = values.brand.trim() !== v.brand || values.model.trim() !== v.model || values.color.trim() !== v.color;

  async function save() {
    const draft = { plate: values.plate.trim(), brand: values.brand.trim(), model: values.model.trim(), color: values.color.trim(), seats: values.seats };
    const problem = vehicleError(draft);
    if (problem) return setMessage({ tone: 'bad', text: problem });
    setBusy(true);
    setMessage(null);
    try {
      await updateVehicle(v.id, { brand: draft.brand, model: draft.model, color: draft.color, seats: draft.seats, ...(verified ? {} : { plate: draft.plate }) });
      setMessage({ tone: 'good', text: identityChanged && verified ? 'Enregistré. Le véhicule repasse en attente de vérification.' : 'Véhicule enregistré.' });
      onChanged();
    } catch (e) {
      setMessage({ tone: 'bad', text: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  }

  async function addPhoto(file: File) {
    setBusy(true);
    setMessage(null);
    try {
      const key = await uploadFile(file, IMAGE_TYPES, (c) => vehiclePhotoUploadUrl(v.id, c));
      await addVehiclePhotos(v.id, [key]);
      onChanged();
    } catch (e) {
      setMessage({ tone: 'bad', text: isLocalError(e) ? e.message : errorMessage(e, "L'envoi du fichier a échoué.") });
    } finally {
      setBusy(false);
    }
  }

  async function remove(photoId: string) {
    try {
      await removeVehiclePhoto(v.id, photoId);
      onChanged();
    } catch (e) {
      setMessage({ tone: 'bad', text: errorMessage(e) });
    }
  }

  return (
    <>
      <Row wrap>
        <Badge text={VEHICLE_VERIFICATION_LABELS[v.verification ?? 'PENDING']} tone={vehicleTone(v.verification ?? 'PENDING')} />
      </Row>
      {v.verification === 'REJECTED' && v.rejectionReason ? <Banner>{v.rejectionReason}</Banner> : null}

      <H2>
        Photos ({v.photos.length}/{MAX_PHOTOS})
      </H2>
      <Body small muted>
        Ajoute 1 à {MAX_PHOTOS} photos récentes : les passagers reconnaissent ainsi ton véhicule au départ.
      </Body>
      <ul className="ui-photos" aria-label="Photos du véhicule">
        {v.photos.map((p, i) => (
          <li key={p.id} className="ui-photos__item">
            {/* Photos servies par URL signée du stockage privé (courte durée, domaine variable) : <img> et non next/image. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="ui-gallery__photo" style={{ width: 104, height: 80 }} src={p.url} alt={`Photo ${i + 1} du véhicule`} loading="lazy" />
            <Button title="Retirer" variant="quiet" aria-label={`Retirer la photo ${i + 1}`} onClick={() => void remove(p.id)} />
          </li>
        ))}
      </ul>
      {v.photos.length < MAX_PHOTOS ? (
        <Row wrap>
          <FilePicker title="Prendre une photo" accept="image/jpeg,image/png" capture loading={busy} onPick={(f) => void addPhoto(f)} />
          <FilePicker title="Choisir une image" accept="image/jpeg,image/png" loading={busy} onPick={(f) => void addPhoto(f)} />
        </Row>
      ) : null}

      <Card as="section">
        <H2>Informations</H2>
        <VehicleFields values={values} onChange={(patch) => setValues((cur) => ({ ...cur, ...patch }))} plateLocked={verified} />
        {verified && identityChanged ? <Banner tone="warn">Changer la marque, le modèle ou la couleur remet le véhicule en attente de vérification.</Banner> : null}
        {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
        <Button title="Enregistrer" onClick={() => void save()} loading={busy} />
      </Card>
    </>
  );
}

/** Détail et modification d'un véhicule (jumeau de app/driver/vehicle/[id].tsx du mobile) : photos (1 à 5), statut de vérification, plaque figée une fois vérifié. */
export function VehicleDetail({ id }: { id: string }) {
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
            <H1>
              {v.brand} {v.model}
            </H1>
            {status.data && status.data.photoCount === 0 ? <Banner tone="warn">Ajoute au moins une photo pour faciliter la vérification.</Banner> : null}
            <Editor key={`${v.verification}-${v.photos.length}`} v={v} onChanged={changed} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}
