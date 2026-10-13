import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { getLegalTexts } from '../../src/api';
import type { LegalDocument, LegalText } from '../../src/api/types';
import { paragraphLine } from '../../src/lib/format';
import { mentionsCappedFee } from '../../src/lib/labels';
import { Banner, Body, H1, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

const DOCUMENTS: LegalDocument[] = ['TERMS', 'PRIVACY', 'DRIVER_CHARTER'];

function LegalBody({ text }: { text: LegalText }) {
  return (
    <>
      <H1>{text.title}</H1>
      {!text.validated && <Banner tone="warn">Version provisoire : ce texte est en cours de relecture par un juriste et peut encore changer.</Banner>}
      {text.paragraphs.map((p, i) => (
        <Body key={i} reading>{paragraphLine(p)}</Body>
      ))}
      {mentionsCappedFee(text.paragraphs) && (
        <Banner tone="warn">À actualiser : ce texte évoque encore une participation aux frais plafonnée, alors que le prix des trajets est désormais libre. Il sera mis à jour après relecture juridique.</Banner>
      )}
      <Body small muted>Version {text.version}</Body>
    </>
  );
}

/** Lecture d'un texte juridique. Accessible depuis l'accueil (avant acceptation) et depuis le profil. */
export default function LegalScreen() {
  const { document } = useLocalSearchParams<{ document?: string }>();
  const wanted = DOCUMENTS.find((d) => d === document);
  const texts = useQuery({ queryKey: ['legal-texts'], queryFn: getLegalTexts });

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
