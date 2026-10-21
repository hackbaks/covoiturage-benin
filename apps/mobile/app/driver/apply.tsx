import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Redirect } from 'expo-router';
import { useState } from 'react';
import { acceptLegal, apiErrorMessage, applyAsDriver, getDriver, getDriverRequirements, getLegalTexts, getMe, httpStatus } from '../../src/api';
import { requirementGroups } from '../../src/driver/requirements';
import { useAuth } from '../../src/auth/store';
import { CheckRow } from '../../src/ui/CheckRow';
import { mentionsCappedFee } from '../../src/lib/labels';
import { paragraphLine } from '../../src/lib/format';
import { Banner, Body, Button, Card, H2, Loading, PageTitle, Screen } from '../../src/ui/kit';
import { ListRow, SectionTitle } from '../../src/ui/components';
import { QueryView } from '../../src/ui/QueryView';

export default function DriverApply() {
  const qc = useQueryClient();
  const driver = useQuery({
    queryKey: ['driver'],
    queryFn: () => getDriver().catch((e) => (httpStatus(e) === 404 || httpStatus(e) === 403 ? null : Promise.reject(e))),
  });
  const requirements = useQuery({ queryKey: ['driver-requirements'], queryFn: getDriverRequirements, staleTime: 10 * 60_000 });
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

  return (
    <Screen>
      <QueryView query={driver}>
        {(d) =>
          !d ? (
            <>
              <PageTitle eyebrow="Conducteur">Devenir conducteur</PageTitle>
              <Body>Tu proposes les places libres d’un trajet que tu fais déjà, et tu fixes toi-même le prix de tes trajets. Ce n’est pas un service de taxi.</Body>
              <Body muted>Nous vérifions ta pièce d’identité, ton permis et ton véhicule avant ta première publication.</Body>
              <SectionTitle title="Pièces à fournir" />
              {requirements.isPending && <Loading label="Chargement des pièces exigées…" />}
              {requirements.isError && (
                <>
                  <Banner tone="warn">{apiErrorMessage(requirements.error)}</Banner>
                  <Button title="Réessayer" variant="secondary" onPress={() => void requirements.refetch()} loading={requirements.isFetching} />
                </>
              )}
              {requirements.data && requirementGroups(requirements.data).map((g) => (
                <Card key={g.key}>
                  <H2>{g.title}</H2>
                  {g.lines.map((l) => (
                    <ListRow key={l.type} icon="file-text" title={l.label} detail={l.expiryRequired ? 'Date d’expiration obligatoire' : undefined} />
                  ))}
                </Card>
              ))}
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
            // Candidature déjà lancée : le dossier (statut, pièces, critères) vit dans l'écran B1.
            <Redirect href="/driver/dossier" />
          )
        }
      </QueryView>
    </Screen>
  );
}
