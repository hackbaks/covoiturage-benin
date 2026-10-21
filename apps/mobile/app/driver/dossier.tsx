import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { getDriverV2 } from '../../src/api';
import { ProgressSummary, go } from '../../src/driver/components';
import { criteriaToFix, driverStatusSummary, publishCriteria, requiredSlots } from '../../src/driver/dossier';
import { Banner, Body, Button, Card, Empty, PageTitle, Screen } from '../../src/ui/kit';
import { ListRow, SectionTitle, StatusPill } from '../../src/ui/components';
import { QueryView } from '../../src/ui/QueryView';
import { isDriverBlocked } from '../../src/lib/driver-status';
import { View } from 'react-native';
import { space } from '../../src/ui/theme';

/** B1 — Mon dossier : statut calculé par l'API, progression des pièces et critères réels de publication. */
export default function Dossier() {
  const query = useQuery({ queryKey: ['driver', 'v2'], queryFn: getDriverV2 });
  return (
    <Screen>
      <PageTitle eyebrow="Dossier conducteur">Mon dossier conducteur</PageTitle>
      <QueryView query={query}>
        {(p) => {
          const summary = driverStatusSummary(p.status, p.complementsRequested);
          const criteria = publishCriteria(p);
          const toFix = criteriaToFix(criteria);
          const blocked = isDriverBlocked(p.status);
          const todo = requiredSlots(p).some((s) => s.kind !== 'VERIFIED' && s.kind !== 'PENDING');
          return (
            <>
              <Card>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm }}>
                  <Body small muted>État du dossier</Body>
                  <StatusPill text={summary.label} tone={summary.tone} dot />
                </View>
                <Body>{summary.message}</Body>
                <ProgressSummary profile={p} />
              </Card>

              {blocked && (
                <>
                  <Banner>{p.status === 'EXPIRED' ? 'Ta publication est bloquée : une pièce est échue.' : 'Ta publication est bloquée : ton compte conducteur est suspendu.'}</Banner>
                  <Button title="Voir le détail" variant="secondary" onPress={() => router.push('/driver/suspendu' as never)} />
                </>
              )}
              {p.complementsRequested && !blocked && <Banner tone="warn">Complément demandé. Ouvre les pièces concernées pour les déposer à nouveau.</Banner>}
              {p.rejectionReason && (p.status === 'REJECTED' || p.complementsRequested) && (
                <Banner tone={p.status === 'REJECTED' ? 'bad' : 'warn'}>{`Message de l’équipe : ${p.rejectionReason}`}</Banner>
              )}

              <SectionTitle title={p.eligibility.eligible ? 'Conditions de publication' : 'Pourquoi je ne peux pas publier'} aside={toFix ? `${toFix} à régler` : 'Tout est en règle'} />
              {criteria.length === 0 ? (
                <Empty title="Aucun critère" />
              ) : (
                <View style={{ gap: space.sm }}>
                  {criteria.map((c) => (
                    <ListRow key={c.key} icon={c.icon} tone={c.kind === 'good' ? 'good' : c.kind === 'bad' ? 'bad' : 'warn'} title={c.title} detail={c.detail} badge={c.badge} onPress={c.target ? () => go(c.target) : undefined} />
                  ))}
                </View>
              )}
              {p.eligibility.eligible && <Banner tone="good">Ton dossier te permet de proposer des trajets.</Banner>}

              <View style={{ gap: space.sm }}>
                <Button title={todo ? 'Compléter mon dossier' : 'Voir mes pièces'} onPress={() => router.push('/driver/pieces' as never)} />
                <Button title="Mes véhicules" variant="secondary" onPress={() => router.push('/driver/vehicles' as never)} />
              </View>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
