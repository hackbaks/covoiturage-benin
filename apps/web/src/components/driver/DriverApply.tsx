'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, ButtonLink, TextField } from '@/components/ui/controls';
import { CheckRow } from '@/components/ui/CheckRow';
import { FilePicker } from '@/components/ui/FilePicker';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, H1, H2, Row, Screen } from '@/components/ui/kit';
import type { DocumentType, DriverDocument } from '@/lib/api-types';
import { formatDate } from '@/lib/datetime';
import { acceptLegal, applyAsDriver, documentUploadUrl, getLegalTexts, getMe, registerDocument } from '@/lib/endpoints';
import { ApiError, errorMessage } from '@/lib/errors';
import { DOCUMENT_LABELS, paragraphLine, VERIFICATION_LABELS, verificationTone } from '@/lib/format';
import { OPTIONAL_DOCUMENTS, REQUIRED_DOCUMENTS } from '@/lib/driver';
import { parseFrDate } from '@/lib/input';
import { mentionsCappedFee } from '@/lib/labels';
import { DRIVER_KEY, ME_KEY, useDriver, useMe } from '@/lib/queries';
import { DOCUMENT_TYPES, isLocalError, uploadFile } from '@/lib/upload';

function DocumentRow({ type, existing, onUploaded }: { type: DocumentType; existing: DriverDocument[]; onUploaded: () => void }) {
  const [expiry, setExpiry] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = existing.at(-1);

  async function upload(file: File) {
    setError(null);
    const expiresAt = expiry.trim() ? parseFrDate(expiry) : undefined;
    if (expiry.trim() && !expiresAt) return setError("Date d'expiration invalide. Exemple : 31/12/2027");
    setBusy(true);
    try {
      const key = await uploadFile(file, DOCUMENT_TYPES, documentUploadUrl);
      await registerDocument({ type, storageKey: key, expiresAt: expiresAt ?? undefined });
      setExpiry('');
      onUploaded();
    } catch (e) {
      setError(isLocalError(e) ? e.message : errorMessage(e, "L'envoi du fichier a échoué."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card as="section">
      <Row wrap>
        <H2>{DOCUMENT_LABELS[type]}</H2>
        {last ? <Badge text={VERIFICATION_LABELS[last.status]} tone={verificationTone(last.status)} /> : <Badge text="Manquant" tone="warn" />}
      </Row>
      {last?.expiresAt ? (
        <Body muted small>
          Expire le {formatDate(last.expiresAt)}
        </Body>
      ) : null}
      {last?.reviewNote ? <Banner tone="warn">{last.reviewNote}</Banner> : null}
      <TextField label="Date d’expiration (JJ/MM/AAAA)" value={expiry} onChange={(e) => setExpiry(e.target.value)} placeholder="31/12/2027" hint="Nous te prévenons avant l’expiration." />
      {error ? <Banner>{error}</Banner> : null}
      <Row wrap>
        <FilePicker title="Prendre une photo" accept="image/jpeg,image/png" capture loading={busy} onPick={(f) => void upload(f)} />
        <FilePicker title={last ? 'Remplacer par un fichier' : 'Choisir un fichier'} accept="image/jpeg,image/png,application/pdf" loading={busy} onPick={(f) => void upload(f)} />
      </Row>
    </Card>
  );
}

/** Candidature et dossier conducteur (jumeau de app/driver/apply.tsx du mobile). */
export function DriverApply() {
  const qc = useQueryClient();
  const driver = useDriver();
  const user = useMe().data;
  const charter = useQuery({ queryKey: ['legal-texts'], queryFn: getLegalTexts, select: (all) => all.find((x) => x.document === 'DRIVER_CHARTER') });
  const [accepted, setAccepted] = useState(false);
  const needsCharter = user?.legal?.driverUpToDate !== true;
  const apply = useMutation({
    mutationFn: async () => {
      if (needsCharter) {
        if (!charter.data) throw new Error('La charte n’est pas encore chargée. Réessaie dans un instant.');
        await acceptLegal('DRIVER_CHARTER', charter.data.version);
        qc.setQueryData(ME_KEY, await getMe());
      }
      return applyAsDriver();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: DRIVER_KEY }),
    onError: (e) => {
      // Texte mis à jour entre-temps : recharger la version courante et redemander l'acceptation.
      if (e instanceof ApiError && e.status === 409) {
        setAccepted(false);
        void qc.invalidateQueries({ queryKey: ['legal-texts'] });
      }
    },
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: DRIVER_KEY });

  return (
    <Screen>
      <QueryView query={driver}>
        {(d) =>
          !d ? (
            <>
              <H1>Devenir conducteur</H1>
              <Body>Tu proposes les places libres d’un trajet que tu fais déjà, et tu fixes toi-même le prix de tes trajets. Ce n’est pas un service de taxi.</Body>
              <Body muted>Nous vérifions ta pièce d’identité, ton permis et ton véhicule avant ta première publication.</Body>
              {needsCharter && charter.data ? (
                <Card as="section">
                  <H2>{charter.data.title}</H2>
                  {!charter.data.validated ? <Banner tone="warn">Version provisoire, en cours de relecture par un juriste.</Banner> : null}
                  {mentionsCappedFee(charter.data.paragraphs) ? (
                    <Banner tone="warn">À actualiser : cette charte évoque encore une participation plafonnée, alors que le prix des trajets est désormais libre. Elle sera mise à jour après relecture juridique.</Banner>
                  ) : null}
                  {charter.data.paragraphs.map((p, i) => (
                    <Body key={i} reading>
                      {paragraphLine(p)}
                    </Body>
                  ))}
                  <CheckRow checked={accepted} onChange={setAccepted}>
                    J’ai lu et j’accepte la charte du conducteur.
                  </CheckRow>
                </Card>
              ) : null}
              {apply.isError ? <Banner>{apply.error instanceof ApiError ? errorMessage(apply.error) : (apply.error as Error).message}</Banner> : null}
              <Button title="Commencer" onClick={() => apply.mutate()} loading={apply.isPending} disabled={needsCharter && !accepted} />
            </>
          ) : (
            <>
              <Row wrap>
                <H1>Mon dossier</H1>
                <Badge text={VERIFICATION_LABELS[d.verificationStatus]} tone={verificationTone(d.verificationStatus)} />
              </Row>
              {d.eligibility.eligible ? <Banner tone="good">Ton dossier est validé : tu peux proposer des trajets.</Banner> : <Banner tone="warn">{d.eligibility.reasons.join(' · ') || 'Dossier en cours de traitement.'}</Banner>}
              {d.rejectionReason ? <Banner>{d.rejectionReason}</Banner> : null}

              <H2>Pièces obligatoires</H2>
              {REQUIRED_DOCUMENTS.map((type) => (
                <DocumentRow key={type} type={type} existing={d.documents.filter((x) => x.type === type)} onUploaded={refresh} />
              ))}
              <H2>Autres pièces (facultatif)</H2>
              {OPTIONAL_DOCUMENTS.map((type) => (
                <DocumentRow key={type} type={type} existing={d.documents.filter((x) => x.type === type)} onUploaded={refresh} />
              ))}

              <H2>Véhicules</H2>
              {d.vehicles.map((v) => (
                <Card key={v.id}>
                  <Body>
                    {v.brand} {v.model} · {v.color}
                  </Body>
                  <Body muted small>
                    {v.plate} · {v.seats} place(s) passagers
                  </Body>
                </Card>
              ))}
              <ButtonLink href="/app/conduire/vehicules/nouveau" title="Ajouter un véhicule" variant="secondary" />
              <Body small muted>
                Les documents sont stockés de façon privée et vus uniquement par l’équipe de vérification.
              </Body>
            </>
          )
        }
      </QueryView>
    </Screen>
  );
}
