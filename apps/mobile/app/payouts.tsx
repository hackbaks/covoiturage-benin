import { useQuery } from '@tanstack/react-query';
import { View } from 'react-native';
import { myPayouts } from '../src/api';
import { formatDateTime } from '../src/lib/datetime';
import { formatXof } from '../src/lib/format';
import { PAYMENT_STATUS_LABELS, paymentTone } from '../src/lib/labels';
import { KeyValue } from '../src/ui/extras';
import { Badge, Body, Card, Empty, H1, H2, Screen } from '../src/ui/kit';
import { QueryView } from '../src/ui/QueryView';

/** Reversements du conducteur : montants à venir, gelés et déjà perçus, avec la commission de chaque trajet. */
export default function Payouts() {
  const query = useQuery({ queryKey: ['payouts'], queryFn: () => myPayouts(50) });
  return (
    <Screen>
      <H1>Mes reversements</H1>
      <QueryView query={query}>
        {(p) => (
          <>
            <Card accessibilityLabel="Résumé des reversements">
              <H2>Résumé</H2>
              <KeyValue label="Déjà reversé" value={formatXof(p.paidXof)} strong />
              <KeyValue label="À venir" value={formatXof(p.upcomingXof)} />
              <KeyValue label="Gelé (litige en cours)" value={formatXof(p.frozenXof)} />
            </Card>
            {p.items.length === 0 ? (
              <Empty title="Aucun reversement" text="Tu seras payé après chaque trajet réalisé, commission déduite." />
            ) : (
              <View style={{ gap: 12 }}>
                {p.items.map((o) => (
                  <Card key={o.id}>
                    <Badge text={PAYMENT_STATUS_LABELS[o.status] ?? o.status} tone={paymentTone(o.status)} />
                    <Body>{o.trip}</Body>
                    <KeyValue label="Prix du trajet" value={formatXof(o.priceXof)} />
                    <KeyValue label="Commission" value={formatXof(o.commissionXof)} />
                    <KeyValue strong label="Reversement" value={formatXof(o.amountXof)} />
                    <Body muted small>{o.paidAt ? `Versé le ${formatDateTime(o.paidAt)}` : `Prévu le ${formatDateTime(o.scheduledFor)}`}</Body>
                  </Card>
                ))}
              </View>
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
