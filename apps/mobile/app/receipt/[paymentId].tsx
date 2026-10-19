import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { Share } from 'react-native';
import { getReceipt } from '../../src/api';
import type { Receipt } from '../../src/api/types';
import { formatDateTime } from '../../src/lib/datetime';
import { formatXof } from '../../src/lib/format';
import { methodLabel } from '../../src/lib/payment';
import { KeyValue } from '../../src/ui/extras';
import { Body, Button, Card, H1, H2, Screen } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { withUuidParams } from '../../src/ui/InvalidLink';

/** Texte du reçu, partageable tel quel. */
export function receiptText(r: Receipt): string {
  const lines = [
    `Reçu ${r.receiptNumber}`,
    `Émis le ${formatDateTime(r.issuedAt)}`,
    `Trajet : ${r.trip.from} → ${r.trip.to} (${formatDateTime(r.trip.departureAt)})`,
    `${r.trip.seats} place(s) × ${formatXof(r.trip.pricePerSeatXof)}`,
    `Total payé : ${formatXof(r.amounts.passengerPaysXof)}`,
    `Commission de la plateforme : ${formatXof(r.amounts.commissionXof)}`,
  ];
  if (r.amounts.refundedXof > 0) lines.push(`Remboursé : ${formatXof(r.amounts.refundedXof)}`);
  return lines.join('\n');
}

function ReceiptScreen() {
  const { paymentId } = useLocalSearchParams<{ paymentId: string }>();
  const query = useQuery({ queryKey: ['receipt', paymentId], queryFn: () => getReceipt(paymentId) });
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
              <KeyValue label={`${r.trip.seats} place(s) × ${formatXof(r.trip.pricePerSeatXof)}`} value={formatXof(r.amounts.subtotalXof)} />
              <KeyValue label="Commission de la plateforme" value={formatXof(r.amounts.commissionXof)} />
              <KeyValue strong label="Total payé" value={formatXof(r.amounts.passengerPaysXof)} />
              <KeyValue label="Moyen de paiement" value={`${methodLabel(r.method)}${r.payerPhoneMasked ? ` · ${r.payerPhoneMasked}` : ''}`} />
              {r.refunds.map((f) => <KeyValue key={f.id} label={`Remboursement${f.processedAt ? ` du ${formatDateTime(f.processedAt)}` : ''}`} value={formatXof(f.amountXof)} />)}
            </Card>
            <Button title="Partager le reçu" variant="secondary" onPress={() => void Share.share({ message: receiptText(r) })} />
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(ReceiptScreen, ['paymentId'], []);
