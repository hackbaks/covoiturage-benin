'use client';

import { useQuery } from '@tanstack/react-query';
import { KeyValue } from '@/components/ui/extras';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Body, Card, Empty, H1, H2, Screen } from '@/components/ui/kit';
import { formatDateTime } from '@/lib/datetime';
import { myPayouts } from '@/lib/endpoints-features';
import { formatXof } from '@/lib/format';
import { PAYMENT_STATUS_LABELS, paymentTone } from '@/lib/labels';

/** Reversements du conducteur : montants à venir, gelés et déjà perçus, avec la commission de chaque trajet (jumeau de app/payouts.tsx). */
export function Payouts() {
  const query = useQuery({ queryKey: ['payouts'], queryFn: () => myPayouts(50) });
  return (
    <Screen>
      <H1>Mes reversements</H1>
      <QueryView query={query}>
        {(p) => (
          <>
            <Card as="section">
              <H2>Résumé</H2>
              <KeyValue label="Déjà reversé" value={formatXof(p.paidXof)} strong />
              <KeyValue label="À venir" value={formatXof(p.upcomingXof)} />
              <KeyValue label="Gelé (litige en cours)" value={formatXof(p.frozenXof)} />
            </Card>
            {p.items.length === 0 ? (
              <Empty title="Aucun reversement" text="Tu seras payé après chaque trajet réalisé, commission déduite." />
            ) : (
              <section className="ui-screen" aria-label="Reversements">
                {p.items.map((o) => (
                  <Card key={o.id} as="article">
                    <Badge text={PAYMENT_STATUS_LABELS[o.status] ?? o.status} tone={paymentTone(o.status)} />
                    <Body>{o.trip}</Body>
                    <KeyValue label="Prix du trajet" value={formatXof(o.priceXof)} />
                    <KeyValue label="Commission" value={formatXof(o.commissionXof)} />
                    <KeyValue strong label="Reversement" value={formatXof(o.amountXof)} />
                    <Body muted small>
                      {o.paidAt ? `Versé le ${formatDateTime(o.paidAt)}` : `Prévu le ${formatDateTime(o.scheduledFor)}`}
                    </Body>
                  </Card>
                ))}
              </section>
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
