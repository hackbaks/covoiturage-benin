import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';
import { apiErrorMessage, DRIVER_VEHICLES_KEY, getDriverForVehicles, httpStatus } from '../../src/api';
import type { DocumentType } from '../../src/api/types';
import { DOCUMENT_LABELS } from '../../src/lib/format';
import { vehicleError } from '../../src/lib/input';
import { ProgressBar, SectionTitle } from '../../src/ui/components';
import { KeyValue } from '../../src/ui/extras';
import { Banner, Body, Button, Card, Chips, PageTitle, Screen, TextField } from '../../src/ui/kit';
import { Text } from '../../src/ui/Text';
import { space, useTheme } from '../../src/ui/theme';
import { MAX_VEHICLE_PHOTOS, newProgress, StepError, submitNewVehicle, type PendingDocument } from '../../src/vehicles/create';
import { askImage } from '../../src/vehicles/DocumentDeposit';
import { expiryError, parseExpiry } from '../../src/vehicles/documents';
import { DEFAULT_VEHICLE_REQUIREMENTS } from '../../src/vehicles/state';
import type { PickedImage } from '../../src/lib/files';

const STEPS = ['Informations', 'Photos', 'Pièces', 'Récapitulatif'] as const;

interface DocDraft {
  file: PickedImage | null;
  expiry: string;
}

/** Ajouter un véhicule en quatre étapes : informations, photos, pièces (carte grise, assurance avec échéance), récapitulatif. */
export default function VehicleNew() {
  const t = useTheme();
  const qc = useQueryClient();
  const profile = useQuery({ queryKey: DRIVER_VEHICLES_KEY, queryFn: getDriverForVehicles });
  const req = profile.data?.requiredDocuments ?? DEFAULT_VEHICLE_REQUIREMENTS;

  const [step, setStep] = useState(0);
  const [plate, setPlate] = useState('');
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [color, setColor] = useState('');
  const [seats, setSeats] = useState(3);
  const [photos, setPhotos] = useState<PickedImage[]>([]);
  const [docs, setDocs] = useState<Partial<Record<DocumentType, DocDraft>>>({});
  const [error, setError] = useState<string | null>(null);
  const [partial, setPartial] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const progress = useRef(newProgress());

  const info = { plate: plate.trim(), brand: brand.trim(), model: model.trim(), color: color.trim(), seats };
  const docOf = (type: DocumentType): DocDraft => docs[type] ?? { file: null, expiry: '' };
  const setDoc = (type: DocumentType, patch: Partial<DocDraft>) => setDocs((cur) => ({ ...cur, [type]: { ...docOf(type), ...patch } }));

  function next() {
    setError(null);
    if (step === 0) {
      const problem = vehicleError(info);
      if (problem) return setError(problem);
    }
    if (step === 2) {
      for (const type of req.vehicle) {
        const d = docOf(type);
        if (!d.file && !d.expiry.trim()) continue;
        if (!d.file) return setError(`${DOCUMENT_LABELS[type] ?? type} : choisis la photo de la pièce.`);
        const problem = expiryError(d.expiry, req.expiryRequired.includes(type));
        if (problem) return setError(`${DOCUMENT_LABELS[type] ?? type} : ${problem}`);
      }
    }
    setStep((s) => Math.min(s + 1, STEPS.length - 1));
  }

  function pendingDocuments(): PendingDocument[] {
    return req.vehicle.flatMap((type) => {
      const d = docOf(type);
      return d.file ? [{ type, file: d.file, expiresAt: parseExpiry(d.expiry) ?? undefined }] : [];
    });
  }

  async function save() {
    setBusy(true);
    setError(null);
    setPartial(null);
    try {
      const id = await submitNewVehicle({ info, photos, documents: pendingDocuments() }, progress.current);
      await qc.invalidateQueries({ queryKey: ['driver'] });
      await qc.invalidateQueries({ queryKey: ['vehicles'] });
      router.replace({ pathname: '/driver/vehicle/[id]', params: { id } });
    } catch (e) {
      if (e instanceof StepError) {
        void qc.invalidateQueries({ queryKey: ['driver'] });
        void qc.invalidateQueries({ queryKey: ['vehicles'] });
        const what = e.step === 'photos' ? 'les photos' : 'les pièces';
        setPartial(`Le véhicule est enregistré, mais ${what} n’ont pas pu être envoyées : ${e.cause instanceof Error && !('isAxiosError' in e.cause) ? e.cause.message : apiErrorMessage(e.cause)}`);
      } else {
        setError(httpStatus(e) === 409 ? 'Cette plaque est déjà enregistrée.' : apiErrorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  }

  const created = progress.current.vehicleId;
  const missingDocs = req.vehicle.filter((type) => !docOf(type).file);

  return (
    <Screen>
      <View style={{ gap: space.xs }}>
        <Text style={{ color: t.muted, fontSize: 13 }}>{`Étape ${step + 1} sur ${STEPS.length} · ${STEPS[step]}`}</Text>
        <ProgressBar value={(step + 1) / STEPS.length} label={`Étape ${step + 1} sur ${STEPS.length}`} />
      </View>
      <PageTitle eyebrow="Véhicule">{step === 3 ? 'Vérifie avant d’enregistrer' : 'Ajouter un véhicule'}</PageTitle>

      {step === 0 && (
        <>
          <TextField label="Plaque d’immatriculation" value={plate} onChangeText={setPlate} autoCapitalize="characters" maxLength={15} />
          <TextField label="Marque" value={brand} onChangeText={setBrand} maxLength={40} placeholder="Toyota" />
          <TextField label="Modèle" value={model} onChangeText={setModel} maxLength={40} placeholder="Corolla" />
          <TextField label="Couleur" value={color} onChangeText={setColor} maxLength={30} placeholder="Gris" />
          <Body>Places passagers (sans le conducteur)</Body>
          <Chips options={[1, 2, 3, 4, 5, 6].map((n) => ({ value: n, label: String(n) }))} value={seats} onChange={setSeats} label="Places passagers" />
        </>
      )}

      {step === 1 && (
        <>
          <SectionTitle title="Photos du véhicule" aside={`${photos.length}/${MAX_VEHICLE_PHOTOS}`} />
          <Body small muted>Ajoute des photos récentes qui montrent la couleur, la marque et la plaque : les passagers reconnaissent ainsi ton véhicule au départ. Tu peux aussi les ajouter plus tard.</Body>
          {photos.map((p, i) => (
            <Card key={`${p.uri}-${i}`}>
              <Body>{`Photo ${i + 1} : ${p.name}`}</Body>
              <Button title="Retirer" variant="quiet" accessibilityLabel={`Retirer la photo ${i + 1}`} onPress={() => setPhotos((cur) => cur.filter((_, j) => j !== i))} />
            </Card>
          ))}
          {photos.length < MAX_VEHICLE_PHOTOS && (
            <Button title="Ajouter une photo" variant="secondary" onPress={() => askImage('Photo du véhicule', 'Montre la couleur, la marque et la plaque.', (f) => { setError(null); setPhotos((cur) => [...cur, f]); }, setError)} />
          )}
        </>
      )}

      {step === 2 && (
        <>
          <SectionTitle title="Pièces du véhicule" />
          <Body small muted>Sans ces pièces en règle, le véhicule ne peut pas servir à publier un trajet. Tu peux aussi les ajouter plus tard depuis la fiche du véhicule.</Body>
          {req.vehicle.map((type) => {
            const d = docOf(type);
            const label = DOCUMENT_LABELS[type] ?? type;
            const needsExpiry = req.expiryRequired.includes(type);
            return (
              <Card key={type}>
                <Text style={{ color: t.text, fontSize: 16, fontWeight: '700' }}>{label}</Text>
                <Button
                  title={d.file ? 'Changer la photo' : 'Choisir la photo'}
                  variant="secondary"
                  accessibilityLabel={`${label} : ${d.file ? 'changer la photo' : 'choisir la photo'}`}
                  onPress={() => askImage(label, 'Cadre la pièce en entier, lisible.', (f) => { setError(null); setDoc(type, { file: f }); }, setError)}
                />
                {d.file && <Body small>Photo choisie : {d.file.name}</Body>}
                <TextField
                  label={needsExpiry ? `${label} : date d’expiration (obligatoire)` : `${label} : date d’expiration (si elle en a une)`}
                  value={d.expiry}
                  onChangeText={(v) => setDoc(type, { expiry: v })}
                  placeholder="JJ/MM/AAAA"
                  keyboardType="numbers-and-punctuation"
                  maxLength={10}
                />
              </Card>
            );
          })}
        </>
      )}

      {step === 3 && (
        <>
          <Card>
            <KeyValue label="Plaque" value={info.plate} strong />
            <KeyValue label="Véhicule" value={`${info.brand} ${info.model}`} />
            <KeyValue label="Couleur" value={info.color} />
            <KeyValue label="Places passagers" value={String(info.seats)} />
            <KeyValue label="Photos" value={photos.length ? String(photos.length) : 'Aucune'} />
          </Card>
          <Card>
            {req.vehicle.map((type) => {
              const d = docOf(type);
              return <KeyValue key={type} label={DOCUMENT_LABELS[type] ?? type} value={d.file ? (d.expiry.trim() ? `Prête, expire le ${d.expiry.trim()}` : 'Prête') : 'À ajouter plus tard'} />;
            })}
          </Card>
          {missingDocs.length > 0 && (
            <Banner tone="warn">{`Il manque : ${missingDocs.map((m) => (DOCUMENT_LABELS[m] ?? m).toLowerCase()).join(', ')}. Le véhicule sera enregistré, mais ne pourra pas servir à publier tant que ces pièces ne sont pas ajoutées et examinées.`}</Banner>
          )}
        </>
      )}

      {error && <Banner>{error}</Banner>}
      {partial && (
        <>
          <Banner tone="warn">{partial}</Banner>
          {created && <Button title="Terminer plus tard" variant="secondary" onPress={() => router.replace({ pathname: '/driver/vehicle/[id]', params: { id: created } })} />}
        </>
      )}

      {step < STEPS.length - 1 ? (
        <Button title="Continuer" onPress={next} />
      ) : (
        <Button title={partial ? 'Réessayer l’envoi' : 'Enregistrer le véhicule'} onPress={save} loading={busy} />
      )}
      {step > 0 && !created && <Button title="Retour" variant="quiet" disabled={busy} onPress={() => { setError(null); setStep((s) => s - 1); }} />}
    </Screen>
  );
}
