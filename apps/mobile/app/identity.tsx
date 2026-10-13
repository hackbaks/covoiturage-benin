import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';
import { apiErrorMessage, identityStatus, identityUploadUrl, submitIdentity } from '../src/api';
import type { IdentityStatusView } from '../src/api/types';
import { useAuth } from '../src/auth/store';
import { formatDate } from '../src/lib/datetime';
import { isLocalError, pickImage, uploadImage } from '../src/lib/files';
import { IDENTITY_LABELS, identityTone } from '../src/lib/labels';
import { Badge, Banner, Body, Button, Card, Chips, H1, H2, Row, Screen } from '../src/ui/kit';
import { QueryView } from '../src/ui/QueryView';

type IdentityDoc = 'ID_CARD' | 'PASSPORT' | 'OTHER';
const DOCS: { value: IdentityDoc; label: string }[] = [
  { value: 'ID_CARD', label: 'Carte nationale' },
  { value: 'PASSPORT', label: 'Passeport' },
  { value: 'OTHER', label: 'Autre pièce officielle' },
];

/** Le propriétaire reçoit le statut détaillé ; la réponse « publique » ne contient que `verified`. */
export const isOwnerView = (v: IdentityStatusView | { verified: boolean }): v is IdentityStatusView => 'status' in v;

/** Vérification d'identité : pièce, photo, envoi sécurisé, statut. Le document n'est vu que par l'équipe de vérification. */
export default function Identity() {
  const user = useAuth((s) => s.user);
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['identity-status', user?.id], queryFn: () => identityStatus(user!.id), enabled: !!user });
  const [doc, setDoc] = useState<IdentityDoc>('ID_CARD');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(source: 'camera' | 'library') {
    setError(null);
    setBusy(true);
    try {
      const file = await pickImage(source);
      if (!file) return;
      const key = await uploadImage(file, (t) => identityUploadUrl(t));
      await submitIdentity({ documentType: doc, storageKey: key });
      await qc.invalidateQueries({ queryKey: ['identity-status', user?.id] });
      await qc.invalidateQueries({ queryKey: ['me'] });
    } catch (e) {
      setError(isLocalError(e) ? e.message : apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  function choose() {
    Alert.alert('Ta pièce d’identité', 'Comment veux-tu l’ajouter ?', [
      { text: 'Prendre une photo', onPress: () => void send('camera') },
      { text: 'Choisir une image', onPress: () => void send('library') },
      { text: 'Annuler', style: 'cancel' },
    ]);
  }

  return (
    <Screen>
      <H1>Vérification d’identité</H1>
      <QueryView query={query}>
        {(v) => {
          const status = isOwnerView(v) ? v.status : v.verified ? 'VERIFIED' : 'NONE';
          const detail = isOwnerView(v) ? v : null;
          return (
            <>
              <Row wrap>
                <Badge text={IDENTITY_LABELS[status]} tone={identityTone(status)} />
                {detail?.verifiedAt && <Body muted small>depuis le {formatDate(detail.verifiedAt)}</Body>}
              </Row>
              {status === 'VERIFIED' && <Banner tone="good">Ton badge « Identité vérifiée » est visible sur ton profil et sur tes trajets.</Banner>}
              {status === 'PENDING' && <Banner tone="warn">Ton document est en cours d’examen. Tu seras prévenu(e) du résultat.</Banner>}
              {status === 'REJECTED' && <Banner>{detail?.rejectionReason ?? 'Ta pièce a été refusée.'} Tu peux déposer un nouveau document.</Banner>}

              {(status === 'NONE' || status === 'REJECTED') && (
                <Card>
                  <H2>Déposer une pièce</H2>
                  <Body>Type de pièce</Body>
                  <Chips options={DOCS} value={doc} onChange={setDoc} label="Type de pièce" />
                  <Body small muted>Photo nette et entière, en cours de validité. JPEG ou PNG, 5 Mo maximum.</Body>
                  {error && <Banner>{error}</Banner>}
                  <Button title="Ajouter la photo de la pièce" onPress={choose} loading={busy} />
                </Card>
              )}
              <Body small muted>Le document est stocké de façon chiffrée, vu uniquement par l’équipe de vérification, et supprimé après un délai s’il est refusé.</Body>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
