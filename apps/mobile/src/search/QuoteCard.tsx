import type { QuoteB } from '../api/stage8-passenger-b';
import { KeyValue } from '../ui/extras';
import { Body, Card, H2 } from '../ui/kit';
import { formatMoney } from './money';

/** Prix, commission et total dans la devise du trajet (devis `GET /bookings/quote`, qui porte `currencyCode`). */
export function QuoteCard({ quote, loading, currencyCode }: { quote: QuoteB | undefined; loading: boolean; currencyCode?: string | null }) {
  if (!quote) return <Card><H2>Prix</H2><Body muted>{loading ? 'Calcul du prix…' : 'Le prix détaillé n’est pas disponible pour le moment.'}</Body></Card>;
  const cur = quote.currencyCode ?? currencyCode;
  const money = (v: number) => formatMoney(v, cur);
  const passengerFee = quote.commission.chargedTo === 'PASSENGER';
  return (
    <Card accessibilityLabel="Détail du prix">
      <H2>Prix</H2>
      <KeyValue numeric label={`${money(quote.priceXof)} × ${quote.seats} place${quote.seats > 1 ? 's' : ''}`} value={money(quote.subtotalXof)} />
      {passengerFee && quote.commissionXof > 0 && <KeyValue numeric label="Commission de la plateforme" value={money(quote.commissionXof)} />}
      <KeyValue numeric strong label="Total à payer" value={money(quote.passengerPaysXof)} />
      {!passengerFee && quote.commissionXof > 0 && <Body muted small>La commission de la plateforme est prélevée sur la part du conducteur : elle n’augmente pas ton total.</Body>}
      {!quote.paymentRequired && <Body muted small>{quote.priceXof === 0 ? 'Trajet gratuit : aucun paiement.' : 'Le paiement dans l’application n’est pas activé : le règlement se fait avec le conducteur.'}</Body>}
    </Card>
  );
}
