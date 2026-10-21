import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { getDriverV2 } from '../../src/api';
import { ProgressSummary, SlotRow, go } from '../../src/driver/components';
import { docKind, documentTitle, otherDocuments, SLOT_ICON, SLOT_LABEL, SLOT_TONE, slotDetail, driverSlots, vehicleSlots, TYPE_ICON } from '../../src/driver/dossier';
import { Body, Button, Card, Empty, PageTitle, Screen } from '../../src/ui/kit';
import { ListRow, SectionTitle } from '../../src/ui/components';
import { QueryView } from '../../src/ui/QueryView';
import { space } from '../../src/ui/theme';

/** B2 — Mes pièces : pièces du conducteur, pièces de chaque véhicule actif, et autres pièces déposées. */
export default function Pieces() {
  const query = useQuery({ queryKey: ['driver', 'v2'], queryFn: getDriverV2 });
  return (
    <Screen>
      <PageTitle eyebrow="Dossier conducteur">Mes pièces</PageTitle>
      <QueryView query={query}>
        {(p) => {
          const own = driverSlots(p);
          const vehicles = p.vehicles.filter((v) => v.active !== false);
          const others = otherDocuments(p);
          if (!own.length && !p.requiredDocuments.vehicle.length && !others.length) {
            return <Empty title="Aucune pièce exigée" text="Aucune pièce n’est demandée pour le moment." />;
          }
          return (
            <>
              <Card>
                <ProgressSummary profile={p} />
              </Card>

              {own.length > 0 && (
                <View style={{ gap: space.sm }}>
                  <SectionTitle title="Mes documents" />
                  {own.map((s) => <SlotRow key={s.key} slot={s} />)}
                </View>
              )}

              {p.requiredDocuments.vehicle.length > 0 &&
                (vehicles.length === 0 ? (
                  <Card>
                    <SectionTitle title="Pièces du véhicule" />
                    <Body muted>Ajoute un véhicule pour déposer sa carte grise et son assurance.</Body>
                    <Button title="Ajouter un véhicule" variant="secondary" onPress={() => router.push('/driver/vehicle-new' as never)} />
                  </Card>
                ) : (
                  vehicles.map((v) => (
                    <View key={v.id} style={{ gap: space.sm }}>
                      <SectionTitle title={`${v.brand} ${v.model}`} aside={v.plate} />
                      {vehicleSlots(p, v).map((s) => <SlotRow key={s.key} slot={s} />)}
                    </View>
                  ))
                ))}

              {others.length > 0 && (
                <View style={{ gap: space.sm }}>
                  <SectionTitle title="Autres pièces déposées" />
                  {others.map((d) => {
                    const kind = docKind(d, p.requiredDocuments.expiryRequired);
                    const plate = d.vehicleId ? p.vehicles.find((v) => v.id === d.vehicleId)?.plate : undefined;
                    return (
                      <ListRow
                        key={d.id}
                        icon={kind === 'VERIFIED' ? TYPE_ICON[d.type] : SLOT_ICON[kind]}
                        tone={SLOT_TONE[kind]}
                        title={documentTitle(d.type) + (plate ? ` · ${plate}` : '')}
                        detail={slotDetail({ kind, doc: d, vehicle: null, needsVehicle: false })}
                        badge={SLOT_LABEL[kind]}
                        onPress={() => go({ pathname: '/driver/piece/[id]', params: { id: d.id } })}
                      />
                    );
                  })}
                </View>
              )}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
