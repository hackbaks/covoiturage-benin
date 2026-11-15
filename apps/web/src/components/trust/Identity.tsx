'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Chips } from '@/components/ui/controls';
import { FilePicker } from '@/components/ui/FilePicker';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, H1, H2, Row, Screen } from '@/components/ui/kit';
import { formatDate } from '@/lib/datetime';
import { identityStatus, identityUploadUrl, submitIdentity } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { IDENTITY_DOCS, isOwnerView, statusOf, type IdentityDoc } from '@/lib/identity';
import { IDENTITY_LABELS, identityTone } from '@/lib/labels';
import { ME_KEY, useMe } from '@/lib/queries';
import { IMAGE_TYPES, isLocalError, uploadFile } from '@/lib/upload';

/** Vérification d'identité : pièce, photo, envoi sécurisé, statut (jumeau de app/identity.tsx). Le document n'est vu que par l'équipe de vérification. */
export function Identity() {
  const qc = useQueryClient();
  const me = useMe();
  const userId = me.data?.id;
  const query = useQuery({ queryKey: ['identity-status', userId], queryFn: () => identityStatus(userId!), enabled: !!userId });
  const [doc, setDoc] = useState<IdentityDoc>('ID_CARD');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function send(file: File) {
    setError(null);
    setBusy(true);
    try {
      const key = await uploadFile(file, IMAGE_TYPES, (c) => identityUploadUrl(c));
      await submitIdentity({ documentType: doc, storageKey: key });
      await qc.invalidateQueries({ queryKey: ['identity-status', userId] });
      await qc.invalidateQueries({ queryKey: ME_KEY });
    } catch (e) {
      setError(isLocalError(e) ? e.message : errorMessage(e, "L'envoi du fichier a échoué."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen>
      <H1>Vérification d’identité</H1>
      <QueryView query={query}>
        {(v) => {
          const status = statusOf(v);
          const detail = isOwnerView(v) ? v : null;
          return (
            <>
              <Row wrap>
                <Badge text={IDENTITY_LABELS[status]} tone={identityTone(status)} />
                {detail?.verifiedAt ? (
                  <Body muted small>
                    depuis le {formatDate(detail.verifiedAt)}
                  </Body>
                ) : null}
              </Row>
              {status === 'VERIFIED' ? <Banner tone="good">Ton badge « Identité vérifiée » est visible sur ton profil et sur tes trajets.</Banner> : null}
              {status === 'PENDING' ? <Banner tone="warn">Ton document est en cours d’examen. Tu seras prévenu(e) du résultat.</Banner> : null}
              {status === 'REJECTED' ? <Banner>{detail?.rejectionReason ?? 'Ta pièce a été refusée.'} Tu peux déposer un nouveau document.</Banner> : null}

              {status === 'NONE' || status === 'REJECTED' ? (
                <Card as="section">
                  <H2>Déposer une pièce</H2>
                  <Body>Type de pièce</Body>
                  <Chips options={IDENTITY_DOCS} value={doc} onChange={setDoc} label="Type de pièce" />
                  <Body small muted>
                    Photo nette et entière, en cours de validité. JPEG ou PNG, 5 Mo maximum.
                  </Body>
                  {error ? <Banner>{error}</Banner> : null}
                  <FilePicker title="Prendre une photo" accept="image/jpeg,image/png" capture loading={busy} onPick={(f) => void send(f)} />
                  <FilePicker title="Choisir une image" accept="image/jpeg,image/png" loading={busy} onPick={(f) => void send(f)} />
                </Card>
              ) : null}
              <Body small muted>
                Le document est stocké de façon chiffrée, vu uniquement par l’équipe de vérification, et supprimé après un délai s’il est refusé.
              </Body>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
