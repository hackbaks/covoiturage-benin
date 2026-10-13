import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { acceptLegal, apiErrorMessage, applyAsDriver, documentUploadUrl, getDriver, getLegalTexts, getMe, httpStatus, registerDocument, uploadToPresigned } from '../../src/api';
import { useAuth } from '../../src/auth/store';
import { CheckRow } from '../../src/ui/CheckRow';
import type { DocumentType } from '../../src/api/types';
import { formatDate } from '../../src/lib/datetime';
import { mentionsCappedFee } from '../../src/lib/labels';
import { DOCUMENT_LABELS, paragraphLine, VERIFICATION_LABELS, verificationTone } from '../../src/lib/format';
import { parseFrDate } from '../../src/lib/input';
import { Badge, Banner, Body, Button, Card, H1, H2, Row, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

const MAX_BYTES = 5 * 1024 * 1024;
const REQUIRED: DocumentType[] = ['ID_CARD', 'DRIVING_LICENSE'];
const OPTIONAL: DocumentType[] = ['VEHICLE_REGISTRATION', 'INSURANCE'];

interface Picked {
  uri: string;
  mimeType: 'image/jpeg' | 'image/png' | 'application/pdf';
  name: string;
  size?: number;
}

async function pick(source: 'camera' | 'library' | 'pdf'): Promise<Picked | null> {
  if (source === 'pdf') {
    const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    const a = r.canceled ? null : r.assets[0];
    return a ? { uri: a.uri, mimeType: 'application/pdf', name: a.name || 'document.pdf', size: a.size } : null;
  }
  const perm = source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) throw new Error("Autorise l'accès dans les réglages pour ajouter ce document.");
  const r = await (source === 'camera' ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync)({ mediaTypes: ['images'], quality: 0.7 });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  const png = a.mimeType === 'image/png';
  return { uri: a.uri, mimeType: png ? 'image/png' : 'image/jpeg', name: a.fileName || (png ? 'document.png' : 'document.jpg'), size: a.fileSize };
}

function DocumentRow({ type, existing, onUploaded }: { type: DocumentType; existing: { status: keyof typeof VERIFICATION_LABELS; expiresAt: string | null; reviewNote: string | null }[]; onUploaded: () => void }) {
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = existing.at(-1);

  async function upload(source: 'camera' | 'library' | 'pdf') {
    setError(null);
    const expiresAt = expiry.trim() ? parseFrDate(expiry) : undefined;
    if (expiry.trim() && !expiresAt) return setError("Date d'expiration invalide. Exemple : 31/12/2027");
    setBusy(true);
    try {
      const file = await pick(source);
      if (!file) return;
      if (file.size && file.size > MAX_BYTES) return setError('Fichier trop lourd (5 Mo maximum).');
      const slot = await documentUploadUrl(file.mimeType);
      await uploadToPresigned(slot, file);
      await registerDocument({ type, storageKey: slot.key, expiresAt: expiresAt ?? undefined });
      setExpiry('');
      onUploaded();
    } catch (e) {
      setError(e instanceof Error && !('isAxiosError' in e) ? e.message : apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function choose() {
    Alert.alert(DOCUMENT_LABELS[type], 'Comment veux-tu l’ajouter ?', [
      { text: 'Prendre une photo', onPress: () => void upload('camera') },
      { text: 'Choisir une image', onPress: () => void upload('library') },
      { text: 'Choisir un PDF', onPress: () => void upload('pdf') },
      { text: 'Annuler', style: 'cancel' },
    ]);
  }

  return (
    <Card>
      <Row wrap>
        <H2>{DOCUMENT_LABELS[type]}</H2>
        {last ? <Badge text={VERIFICATION_LABELS[last.status]} tone={verificationTone(last.status)} /> : <Badge text="Manquant" tone="warn" />}
      </Row>
      {last?.expiresAt && <Body muted small>Expire le {formatDate(last.expiresAt)}</Body>}
      {last?.reviewNote && <Banner tone="warn">{last.reviewNote}</Banner>}
      <TextField label="Date d’expiration (JJ/MM/AAAA)" value={expiry} onChangeText={setExpiry} keyboardType="numbers-and-punctuation" placeholder="31/12/2027" hint="Nous te prévenons avant l’expiration." />
      {error && <Banner>{error}</Banner>}
      <Button title={last ? 'Remplacer le document' : 'Ajouter le document'} variant="secondary" onPress={choose} loading={busy} />
    </Card>
  );
}

export default function DriverApply() {
  const qc = useQueryClient();
  const driver = useQuery({
    queryKey: ['driver'],
    queryFn: () => getDriver().catch((e) => (httpStatus(e) === 404 || httpStatus(e) === 403 ? null : Promise.reject(e))),
  });
  const { user, setUser } = useAuth();
  const charter = useQuery({ queryKey: ['legal-texts'], queryFn: getLegalTexts, select: (all) => all.find((x) => x.document === 'DRIVER_CHARTER') });
  const [accepted, setAccepted] = useState(false);
  const needsCharter = user?.legal?.driverUpToDate !== true;
  const apply = useMutation({
    mutationFn: async () => {
      if (needsCharter) {
        if (!charter.data) throw new Error('La charte n’est pas encore chargée. Réessaie dans un instant.');
        await acceptLegal('DRIVER_CHARTER', charter.data.version);
        setUser(await getMe());
      }
      return applyAsDriver();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['driver'] }),
    onError: (e) => {
      // Texte mis à jour entre-temps : recharger la version courante et redemander l'acceptation.
      if (httpStatus(e) === 409) {
        setAccepted(false);
        void qc.invalidateQueries({ queryKey: ['legal-texts'] });
      }
    },
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['driver'] });

  return (
    <Screen>
      <QueryView query={driver}>
        {(d) =>
          !d ? (
            <>
              <H1>Devenir conducteur</H1>
              <Body>Tu proposes les places libres d’un trajet que tu fais déjà, et tu fixes toi-même le prix de tes trajets. Ce n’est pas un service de taxi.</Body>
              <Body muted>Nous vérifions ta pièce d’identité, ton permis et ton véhicule avant ta première publication.</Body>
              {needsCharter && charter.data && (
                <Card>
                  <H2>{charter.data.title}</H2>
                  {!charter.data.validated && <Banner tone="warn">Version provisoire, en cours de relecture par un juriste.</Banner>}
                  {mentionsCappedFee(charter.data.paragraphs) && <Banner tone="warn">À actualiser : cette charte évoque encore une participation plafonnée, alors que le prix des trajets est désormais libre. Elle sera mise à jour après relecture juridique.</Banner>}
                  {charter.data.paragraphs.map((p, i) => <Body key={i} reading>{paragraphLine(p)}</Body>)}
                  <CheckRow checked={accepted} onChange={setAccepted} label="J’ai lu et j’accepte la charte du conducteur">J’ai lu et j’accepte la charte du conducteur.</CheckRow>
                </Card>
              )}
              {apply.isError && <Banner>{apply.error instanceof Error && !('isAxiosError' in apply.error) ? apply.error.message : apiErrorMessage(apply.error)}</Banner>}
              <Button title="Commencer" onPress={() => apply.mutate()} loading={apply.isPending} disabled={needsCharter && !accepted} />
            </>
          ) : (
            <>
              <Row wrap>
                <H1>Mon dossier</H1>
                <Badge text={VERIFICATION_LABELS[d.verificationStatus]} tone={verificationTone(d.verificationStatus)} />
              </Row>
              {d.eligibility.eligible ? (
                <Banner tone="good">Ton dossier est validé : tu peux proposer des trajets.</Banner>
              ) : (
                <Banner tone="warn">{d.eligibility.reasons.join(' · ') || 'Dossier en cours de traitement.'}</Banner>
              )}
              {d.rejectionReason && <Banner>{d.rejectionReason}</Banner>}

              <H2>Pièces obligatoires</H2>
              {REQUIRED.map((type) => <DocumentRow key={type} type={type} existing={d.documents.filter((x) => x.type === type)} onUploaded={refresh} />)}
              <H2>Autres pièces (facultatif)</H2>
              {OPTIONAL.map((type) => <DocumentRow key={type} type={type} existing={d.documents.filter((x) => x.type === type)} onUploaded={refresh} />)}

              <H2>Véhicules</H2>
              {d.vehicles.map((v) => (
                <Card key={v.id}>
                  <Body>{v.brand} {v.model} · {v.color}</Body>
                  <Body muted>{v.plate} · {v.seats} place(s) passagers</Body>
                </Card>
              ))}
              <View>
                <Button title="Ajouter un véhicule" variant="secondary" onPress={() => router.push('/driver/vehicle-new')} />
              </View>
              <Body small muted>Les documents sont stockés de façon privée et vus uniquement par l’équipe de vérification.</Body>
            </>
          )
        }
      </QueryView>
    </Screen>
  );
}
