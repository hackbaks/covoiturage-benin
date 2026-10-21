import { useQuery } from '@tanstack/react-query';
import { router, type Href } from 'expo-router';
import { View } from 'react-native';
import { DRIVER_VEHICLES_KEY, getDriverForVehicles } from '../../src/api';
import { DRIVER_STATUS_LABEL, DRIVER_STATUS_TONE, isDriverBlocked } from '../../src/lib/driver-status';
import { Icon, ListRow, SectionTitle, StatusPill } from '../../src/ui/components';
import { Body, Button, Card, Empty, PageTitle, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { Text } from '../../src/ui/Text';
import { space, useTheme } from '../../src/ui/theme';
import { cancellationsDetail, expiredDocuments, expiredLine, reasonLine, suspendedLine, suspensionCause, suspensionTitle } from '../../src/vehicles/suspension';

/** Compte conducteur suspendu ou expiré : la cause, ce qui est arrivé aux trajets, et que faire. */
export default function Suspended() {
  const t = useTheme();
  const query = useQuery({ queryKey: DRIVER_VEHICLES_KEY, queryFn: getDriverForVehicles });
  return (
    <Screen>
      <QueryView query={query}>
        {(driver) => {
          if (!isDriverBlocked(driver.status)) {
            return (
              <Empty
                title="Ton compte n’est pas suspendu"
                text="Tu peux publier des trajets dès que ton dossier est en règle."
                action={<Button title="Retour à mon espace conducteur" variant="secondary" onPress={() => router.replace('/(tabs)/drive')} />}
              />
            );
          }
          const plates = Object.fromEntries(driver.vehicles.map((v) => [v.id, v.plate]));
          const expired = expiredDocuments(driver.documents, plates);
          return (
            <>
              <StatusPill text={DRIVER_STATUS_LABEL[driver.status]} tone={DRIVER_STATUS_TONE[driver.status]} dot />
              <PageTitle eyebrow="Compte">{suspensionTitle(driver.status)}</PageTitle>

              <Card>
                <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
                  <Icon name="alert-triangle" size={20} color={t.danger} />
                  <Text accessibilityRole="header" style={{ color: t.danger, fontSize: 16, fontWeight: '700', flex: 1 }}>Tu ne peux plus publier de trajet</Text>
                </View>
                <Body>{suspensionCause(driver.suspendedFor, driver.status)}</Body>
                {suspendedLine(driver.suspendedAt) && <Body muted>{suspendedLine(driver.suspendedAt)}</Body>}
                {reasonLine(driver.suspensionReason) && <Body>{reasonLine(driver.suspensionReason)}</Body>}
              </Card>

              {expired.length > 0 && (
                <>
                  <SectionTitle title="Pièces expirées" />
                  <View style={{ gap: space.sm }}>
                    {expired.map((e) => (
                      <ListRow key={e.id} icon="file-text" tone="bad" title={e.label} detail={expiredLine(e)} badge="Expirée" />
                    ))}
                  </View>
                </>
              )}

              <SectionTitle title="Ce qui est arrivé à tes trajets" />
              <View style={{ gap: space.sm }}>
                <ListRow
                  icon="x-circle"
                  tone="bad"
                  title="Trajets à venir annulés"
                  detail={driver.cancelledTrips ? cancellationsDetail(driver.cancelledTrips).join('\n') : 'Les trajets à venir ont été annulés et les passagers prévenus.'}
                />
                <ListRow icon="slash" tone="neutral" title="Publication de nouveaux trajets désactivée" detail="Tu pourras publier de nouveau une fois ton compte rétabli." />
              </View>

              <View style={{ gap: space.sm }}>
                {driver.status === 'EXPIRED' && <Button title="Mettre mes pièces à jour" onPress={() => router.push('/driver/pieces' as Href)} />}
                <Button title="Contacter le support" variant={driver.status === 'EXPIRED' ? 'secondary' : 'primary'} onPress={() => router.push({ pathname: '/incident/new', params: { category: 'OTHER' } })} />
                <Button title="Voir mes trajets annulés" variant="secondary" onPress={() => router.push('/driver/trips-annules' as Href)} />
              </View>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
