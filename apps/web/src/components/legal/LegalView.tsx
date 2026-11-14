'use client';

import { useQuery } from '@tanstack/react-query';
import { QueryView } from '@/components/ui/QueryView';
import { Banner, Body, H1, Screen } from '@/components/ui/kit';
import type { LegalDocument, LegalText } from '@/lib/api-types';
import { getLegalTexts } from '@/lib/endpoints';
import { paragraphLine } from '@/lib/format';
import { mentionsCappedFee } from '@/lib/labels';

export const LEGAL_DOCUMENTS: readonly LegalDocument[] = ['TERMS', 'PRIVACY', 'DRIVER_CHARTER'];

function LegalBody({ text }: { text: LegalText }) {
  return (
    <>
      <H1>{text.title}</H1>
      {!text.validated ? <Banner tone="warn">Version provisoire : ce texte est en cours de relecture par un juriste et peut encore changer.</Banner> : null}
      {text.paragraphs.map((p, i) => (
        <Body key={i} reading>
          {paragraphLine(p)}
        </Body>
      ))}
      {mentionsCappedFee(text.paragraphs) ? (
        <Banner tone="warn">À actualiser : ce texte évoque encore une participation aux frais plafonnée, alors que le prix des trajets est désormais libre. Il sera mis à jour après relecture juridique.</Banner>
      ) : null}
      <Body small muted>
        Version {text.version}
      </Body>
    </>
  );
}

/** Lecture d'un texte juridique. Accessible avant l'acceptation et depuis le profil. */
export function LegalView({ document }: { document: string }) {
  const wanted = LEGAL_DOCUMENTS.find((d) => d === document);
  const texts = useQuery({ queryKey: ['legal-texts'], queryFn: getLegalTexts, enabled: !!wanted });
  return (
    <Screen>
      {!wanted ? (
        <Banner>Ce texte n’existe pas.</Banner>
      ) : (
        <QueryView query={texts}>
          {(all) => {
            const text = all.find((t) => t.document === wanted);
            return text ? <LegalBody text={text} /> : <Banner>Ce texte n’est pas disponible pour le moment.</Banner>;
          }}
        </QueryView>
      )}
    </Screen>
  );
}
