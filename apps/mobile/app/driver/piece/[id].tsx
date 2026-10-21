import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { getDriverV2 } from '../../../src/api';
import { docKind, documentTitle, SLOT_LABEL, SLOT_TONE } from '../../../src/driver/dossier';
import { Banner, Body, Button, Card, Empty, PageTitle, Screen } from '../../../src/ui/kit';
import { KeyValue } from '../../../src/ui/extras';
import { StatusPill } from '../../../src/ui/components';
import { QueryView } from '../../../src/ui/QueryView';
import { formatDate } from '../../../src/lib/datetime';

/** B4 — Détail d'une pièce, avec le motif du refus ou de la demande de complément. Aucune suppression côté conducteur : on dépose une nouvelle pièce. */
export default function PieceDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useQuery({ queryKey: ['driver', 'v2'], queryFn: getDriverV2 });
  return (
    <Screen>
      <QueryView query={query}>
        {(p) => {
          const doc = p.documents.find((d) => d.id === id);
          if (!doc) {
            return <Empty title="Pièce introuvable" text="Cette pièce n’existe plus dans ton dossier." action={<Button title="Mes pièces" variant="secondary" onPress={() => router.replace('/driver/pieces' as never)} />} />;
          }
          const kind = docKind(doc, p.requiredDocuments.expiryRequired);
          const vehicle = doc.vehicleId ? p.vehicles.find((v) => v.id === doc.vehicleId) : undefined;
          const canRedo = kind === 'REJECTED' || kind === 'EXPIRED' || kind === 'NO_EXPIRY' || kind === 'TO_COMPLETE';
          return (
            <>
              <PageTitle eyebrow="Dossier conducteur">{documentTitle(doc.type)}</PageTitle>
              <StatusPill text={SLOT_LABEL[kind]} tone={SLOT_TONE[kind]} dot />
              {kind === 'REJECTED' && <Banner>{doc.reviewNote?.trim() ? `Motif du refus : ${doc.reviewNote.trim()}` : 'Cette pièce a été refusée. Aucun motif n’a été indiqué.'}</Banner>}
              {kind === 'TO_COMPLETE' && <Banner tone="warn">{doc.reviewNote?.trim() ? `Complément demandé : ${doc.reviewNote.trim()}` : 'Un complément est demandé pour cette pièce.'}</Banner>}
              {kind === 'EXPIRED' && <Banner>Cette pièce est échue. Dépose une pièce en cours de validité.</Banner>}
              {kind === 'NO_EXPIRY' && <Banner tone="warn">La date d’expiration est obligatoire pour cette pièce. Dépose-la de nouveau avec sa date.</Banner>}
              {kind === 'PENDING' && <Banner tone="warn">Cette pièce est en cours d’examen.</Banner>}
              {kind === 'VERIFIED' && <Banner tone="good">Cette pièce est validée.</Banner>}
              <Card>
                <KeyValue label="Déposée le" value={formatDate(doc.createdAt)} />
                {doc.expiresAt && <KeyValue label="Expire le" value={formatDate(doc.expiresAt)} />}
                {vehicle && <KeyValue label="Véhicule" value={`${vehicle.brand} ${vehicle.model} · ${vehicle.plate}`} />}
              </Card>
              {canRedo && (
                <>
                  <Body small muted>Pour remplacer cette pièce, dépose-en une nouvelle du même type : la pièce refusée ou échue ne compte plus dans ton dossier.</Body>
                  <Button
                    title="Déposer une nouvelle pièce"
                    onPress={() => router.push({ pathname: '/driver/piece-new', params: { type: doc.type, ...(doc.vehicleId ? { vehicleId: doc.vehicleId } : {}) } } as never)}
                  />
                </>
              )}
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
