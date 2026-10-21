import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { DRIVER_VEHICLES_KEY, getDriverForVehicles, listMyVehicles } from '../../src/api';
import { isDriverBlocked } from '../../src/lib/driver-status';
import { VEHICLE_VERIFICATION_LABELS, vehicleTone } from '../../src/lib/labels';
import { IconCircle, StatusPill } from '../../src/ui/components';
import { Badge, Banner, Body, Button, Card, Empty, PageTitle, Row, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { fixSummary, VEHICLE_STATE_LABEL, VEHICLE_STATE_TONE } from '../../src/vehicles/state';
import { buildVehicleViews } from '../../src/vehicles/views';

/**
 * Mes véhicules et leur statut de vérification. Chaque véhicule porte aussi une pastille d'état (Actif, Pièces manquantes,
 * Pièce expirée, Bloqué…) calculée depuis le dossier conducteur ; toucher une ligne ouvre la fiche, qui dit quoi corriger.
 * Si le dossier ne se charge pas, la liste reste affichée sans pastille.
 */
export default function Vehicles() {
  const query = useQuery({ queryKey: ['vehicles'], queryFn: listMyVehicles });
  const driver = useQuery({ queryKey: DRIVER_VEHICLES_KEY, queryFn: getDriverForVehicles });
  const views = driver.data ? buildVehicleViews(driver.data) : [];
  const blocked = isDriverBlocked(driver.data?.status);
  return (
    <Screen>
      <PageTitle eyebrow="Véhicule">Mes véhicules</PageTitle>
      {blocked && (
        <>
          <Banner>Ton compte conducteur est bloqué : aucun véhicule ne peut servir à publier un trajet.</Banner>
          <Button title="Voir mon compte" variant="secondary" onPress={() => router.push('/driver/suspendu')} />
        </>
      )}
      <QueryView query={query}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="Aucun véhicule" text="Ajoute ton véhicule avec des photos pour proposer des trajets." />
          ) : (
            <View style={{ gap: 12 }}>
              {list.map((v) => {
                const view = views.find((x) => x.vehicle.id === v.id);
                return (
                  <Card key={v.id} onPress={() => router.push({ pathname: '/driver/vehicle/[id]', params: { id: v.id } })} accessibilityLabel={`Véhicule ${v.brand} ${v.model}`}>
                    {view && <StatusPill text={VEHICLE_STATE_LABEL[view.state]} tone={VEHICLE_STATE_TONE[view.state]} dot />}
                    <Row wrap>
                      <Badge text={VEHICLE_VERIFICATION_LABELS[v.verification ?? 'PENDING']} tone={vehicleTone(v.verification ?? 'PENDING')} />
                      {v.active === false && <Badge text="Désactivé" tone="neutral" />}
                    </Row>
                    <Row gap={12}>
                      <IconCircle name="truck" tint="blue" />
                      <View style={{ flex: 1 }}>
                        <Body style={{ fontWeight: '700' }}>{v.brand} {v.model} · {v.color}</Body>
                        <Body muted small>{v.plate} · {v.seats} place(s) passagers</Body>
                      </View>
                    </Row>
                    {view && fixSummary(view.state, view.issues) ? <Body small>{`À corriger : ${fixSummary(view.state, view.issues)}`}</Body> : null}
                  </Card>
                );
              })}
            </View>
          )
        }
      </QueryView>
      <Button title="Ajouter un véhicule" onPress={() => router.push('/driver/vehicle-new')} />
    </Screen>
  );
}
