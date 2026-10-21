import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Share } from 'react-native';
import { getReceipt, getTrip } from '../../src/api';
import type { TripB } from '../../src/api/stage8-passenger-b';
import type { Receipt } from '../../src/api/types';
import { formatDateTime } from '../../src/lib/datetime';
import { methodLabel } from '../../src/lib/payment';
import { formatMoney } from '../../src/search/money';
import { KeyValue } from '../../src/ui/extras';
import { Body, Button, Card, H1, H2, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';

/** Texte du reçu, partageable tel quel. */
export function receiptText(r: Receipt, currencyCode?: string | null, commissionVersion?: string | null): string {
  const money = (v: number) => formatMoney(v, currencyCode);
  const lines = [
    `Reçu ${r.receiptNumber}`,
    `Émis le ${formatDateTime(r.issuedAt)}`,
    `Trajet : ${r.trip.from} → ${r.trip.to} (${formatDateTime(r.trip.departureAt)})`,
    `${r.trip.seats} place(s) × ${money(r.trip.pricePerSeatXof)}`,
    `Total payé : ${money(r.amounts.passengerPaysXof)}`,
    `Commission de la plateforme : ${money(r.amounts.commissionXof)}`,
  ];
  if (r.amounts.refundedXof > 0) lines.push(`Remboursé : ${money(r.amounts.refundedXof)}`);
  if (commissionVersion) lines.push(`Règles appliquées : commission v${commissionVersion}`);
  return lines.join('\n');
}

export default function ReceiptScreen() {
  const { paymentId, currency, commissionVersion } = useLocalSearchParams<{ paymentId: string; currency?: string; commissionVersion?: string }>();
  const query = useQuery({ queryKey: ['receipt', paymentId], queryFn: () => getReceipt(paymentId) });
  // Le reçu ne porte pas la devise : elle vient de l'écran de paiement, sinon du trajet.
  const trip = useQuery({ queryKey: ['trip', query.data?.trip.id], queryFn: () => getTrip(query.data!.trip.id), enabled: !!query.data && !currency, retry: false });
  const currencyCode = currency || (trip.data as TripB | undefined)?.currencyCode;
  const money = (v: number) => formatMoney(v, currencyCode);
  return (
    <Screen>
      <QueryView query={query}>
        {(r) => (
          <>
            <H1>Reçu</H1>
            <Body muted>{r.receiptNumber} · {formatDateTime(r.issuedAt)}</Body>
            <Card>
              <H2>{r.trip.from} → {r.trip.to}</H2>
              <Body muted>{formatDateTime(r.trip.departureAt)}</Body>
              <KeyValue label="Passager" value={r.passenger ?? '—'} />
              <KeyValue label="Conducteur" value={r.driver ?? '—'} />
              <KeyValue label={`${r.trip.seats} place(s) × ${money(r.trip.pricePerSeatXof)}`} value={money(r.amounts.subtotalXof)} />
              <KeyValue label="Commission de la plateforme" value={money(r.amounts.commissionXof)} />
              <KeyValue strong label="Total payé" value={money(r.amounts.passengerPaysXof)} />
              <KeyValue label="Moyen de paiement" value={`${methodLabel(r.method)}${r.payerPhoneMasked ? ` · ${r.payerPhoneMasked}` : ''}`} />
              {r.refunds.map((f) => <KeyValue key={f.id} label={`Remboursement${f.processedAt ? ` du ${formatDateTime(f.processedAt)}` : ''}`} value={money(f.amountXof)} />)}
              {commissionVersion ? <Body small muted>Règles appliquées : commission v{commissionVersion}</Body> : null}
            </Card>
            <Button title="Partager le reçu" variant="secondary" onPress={() => void Share.share({ message: receiptText(r, currencyCode, commissionVersion) })} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}
