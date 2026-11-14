'use client';

import { useQuery } from '@tanstack/react-query';
import { KeyValue } from '@/components/ui/extras';
import { Body, Card, H2 } from '@/components/ui/kit';
import { getCommissionConfig } from '@/lib/endpoints-features';
import { formatXof } from '@/lib/format';
import { computeAmounts, DEFAULT_COMMISSION, describeCommission, previewSentence } from '@/lib/money';
import { parseFare } from '@/lib/trip-payload';

/** Aperçu du prix : « le passager paie X, tu reçois Y après commission Z % » (commission lue côté serveur). */
export function FarePreview({ fare }: { fare: string }) {
  const config = useQuery({ queryKey: ['commission-config'], queryFn: getCommissionConfig, staleTime: 5 * 60_000 });
  const policy = config.data?.commission ?? DEFAULT_COMMISSION;
  const price = parseFare(fare);
  const a = price ? computeAmounts(price, 1, policy) : null;
  return (
    <Card as="section">
      <H2>Aperçu du prix</H2>
      {price === undefined || price === null ? (
        <Body muted>{price === null ? 'Saisis un montant entier en FCFA.' : 'Saisis un prix pour voir ce que paiera le passager et ce que tu recevras.'}</Body>
      ) : (
        <>
          <Body>{previewSentence(price, policy)}</Body>
          {a ? (
            <>
              <KeyValue label="Prix par passager" value={formatXof(price)} />
              <KeyValue label={`Commission (${describeCommission(policy)}, à la charge ${policy.chargedTo === 'DRIVER' ? 'du conducteur' : 'du passager'})`} value={formatXof(a.commissionXof)} />
              <KeyValue label="Le passager paie" value={formatXof(a.passengerPaysXof)} />
              <KeyValue strong label="Tu reçois" value={formatXof(a.driverNetXof)} />
            </>
          ) : null}
        </>
      )}
      {config.isError ? (
        <Body small muted>
          Commission indicative : le taux exact n’a pas pu être chargé.
        </Body>
      ) : null}
    </Card>
  );
}
