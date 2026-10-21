import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { apiErrorMessage, getQuote, httpStatus, processPayment, reservationDetail } from '../../src/api';
import type { PaymentMethod } from '../../src/api/types';
import type { PaymentOutcomeB, QuoteB, ReservationDetailB } from '../../src/api/stage8-passenger-b';
import { commissionRulesLine, reservationCurrency } from '../../src/booking/currency';
import { useAuth } from '../../src/auth/store';
import { formatCountdown } from '../../src/lib/countdown';
import { formatDateTime } from '../../src/lib/datetime';
import { formatMoney } from '../../src/search/money';
import { Attempt, attemptAfter, isValidPayPhone, methodLabel, PAYMENT_METHODS, startAttempt, viewOf } from '../../src/lib/payment';
import { DemoBanner, KeyValue } from '../../src/ui/extras';
import { Banner, Body, Button, Card, Chips, H2, PageTitle, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { useCountdown } from '../../src/ui/useCountdown';

/**
 * Paiement Mobile Money d'une réservation. Écran transactionnel : aucune animation d'entrée.
 * Une clé `Idempotency-Key` est générée pour chaque tentative et conservée pour les relances (coupure réseau) ; seul un échec
 * confirmé par le serveur ouvre une NOUVELLE tentative avec une nouvelle clé.
 */
export default function Payment() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const booking = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) as Promise<ReservationDetailB> });
  const quote = useQuery({ queryKey: ['quote', booking.data?.tripId, booking.data?.seats], queryFn: () => getQuote(booking.data!.tripId, booking.data!.seats), enabled: !!booking.data });
  // Devise de la réservation, puis du résultat du paiement ; repli sur le devis.
  const [outcome, setOutcome] = useState<PaymentOutcomeB | null>(null);
  const currency = reservationCurrency(booking.data) ?? outcome?.currencyCode ?? (quote.data as QuoteB | undefined)?.currencyCode;
  const money = (v: number) => formatMoney(v, currency);
  const rulesLine = commissionRulesLine(booking.data?.commissionVersion);
  const [method, setMethod] = useState<PaymentMethod>('MTN_MOMO');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [attempt, setAttempt] = useState<Attempt>(() => startAttempt());
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const remaining = useCountdown(booking.data?.status === 'AWAITING_PAYMENT' ? booking.data.expiresAt : null);

  async function pay() {
    if (!isValidPayPhone(phone)) return setError('Numéro Mobile Money invalide. Exemple : +229 01 97 00 00 00');
    setBusy(true);
    setError(null);
    try {
      const res = await processPayment(attempt.key, { bookingId, method, phone: phone.trim() });
      setOutcome(res);
      setAttempt((cur) => attemptAfter(cur, res)); // échec confirmé : nouvelle clé pour « Réessayer »
      void qc.invalidateQueries({ queryKey: ['reservation', bookingId] });
      void qc.invalidateQueries({ queryKey: ['bookings'] });
      void qc.invalidateQueries({ queryKey: ['reservations'] });
    } catch (e) {
      // Pas de réponse (réseau coupé) : le paiement a peut-être abouti. On GARDE la clé : relancer ne débite pas deux fois.
      setError(httpStatus(e) === null ? 'La connexion a été coupée. Vérifie ton réseau puis appuie sur « Relancer » : tu ne seras pas débité(e) deux fois.' : apiErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  const view = viewOf(outcome);
  const expired = remaining === 0;

  return (
    <Screen>
      <DemoBanner />
      <QueryView query={booking}>
        {(b) => {
          if (view === 'confirmed' && outcome) {
            return (
              <>
                <PageTitle eyebrow="Paiement">Paiement confirmé</PageTitle>
                <Banner tone="good">
                  {outcome.bookingStatus === 'ACCEPTED'
                    ? `Ton paiement de ${money(outcome.amounts.passengerPaysXof)} est en sécurité. Ta place est confirmée.`
                    : `Ton paiement de ${money(outcome.amounts.passengerPaysXof)} est en sécurité. Le conducteur va répondre à ta demande.`}
                </Banner>
                <Card>
                  <KeyValue numeric label="Montant" value={money(outcome.amounts.passengerPaysXof)} strong />
                  <KeyValue label="Moyen de paiement" value={`${methodLabel(outcome.method)}${outcome.payerPhoneMasked ? ` · ${outcome.payerPhoneMasked}` : ''}`} />
                  {rulesLine && <Body small muted>{rulesLine}</Body>}
                </Card>
                <Button title="Voir le reçu" variant="secondary" onPress={() => router.push({ pathname: '/receipt/[paymentId]', params: { paymentId: outcome.paymentId } })} />
                <Button
                  title="Continuer"
                  onPress={() =>
                    router.replace({
                      pathname: '/reserver/[tripId]',
                      params: { tripId: b.tripId, bookingId: b.id, status: outcome.bookingStatus, mode: b.bookingModeSnapshot ?? '' },
                    })
                  }
                />
              </>
            );
          }
          if (view === 'refunded' && outcome) {
            return (
              <>
                <PageTitle eyebrow="Paiement">Paiement remboursé</PageTitle>
                <Banner tone="warn">{outcome.failureReason ?? 'La réservation n’était plus ouverte : tu seras remboursé(e).'}</Banner>
                <Button title="Retour à mes réservations" onPress={() => router.replace('/(tabs)/bookings')} />
              </>
            );
          }
          if (b.status !== 'AWAITING_PAYMENT') {
            return (
              <>
                <PageTitle eyebrow="Paiement">Paiement</PageTitle>
                <Banner tone="warn">Cette réservation n’attend plus de paiement.</Banner>
                <Button title="Voir ma réservation" onPress={() => router.replace({ pathname: '/booking/[id]', params: { id: b.id } })} />
              </>
            );
          }
          return (
            <>
              <PageTitle eyebrow="Paiement">Payer ma réservation</PageTitle>
              <Body>{b.trip.originLabel} → {b.trip.destinationLabel}</Body>
              <Body muted>{formatDateTime(b.trip.departureAt)} · {b.seats} place{b.seats > 1 ? 's' : ''}</Body>

              {remaining !== null && (
                <Banner tone={expired ? 'bad' : 'warn'}>
                  {expired ? 'Le délai de paiement est dépassé : refais ta demande de réservation.' : `Tu as encore ${formatCountdown(remaining)} pour payer. Passé ce délai, la demande expire sans rien débiter.`}
                </Banner>
              )}

              <QueryView query={quote}>
                {(q) => (
                  <Card accessibilityLabel="Montant à payer">
                    <H2>Montant</H2>
                    <KeyValue numeric label={`${money(q.priceXof)} × ${q.seats} place${q.seats > 1 ? 's' : ''}`} value={money(q.subtotalXof)} />
                    {q.commission.chargedTo === 'PASSENGER' && <KeyValue numeric label="Commission" value={money(q.commissionXof)} />}
                    <KeyValue numeric strong label="Total à payer" value={money(q.passengerPaysXof)} />
                    {rulesLine && <Body small muted>{rulesLine}</Body>}
                  </Card>
                )}
              </QueryView>

              {view === 'failed' && (
                <Banner>{outcome?.failureReason ?? 'Le paiement n’a pas abouti.'} Rien n’a été débité : tu peux réessayer.</Banner>
              )}

              <Body>Moyen de paiement</Body>
              <Chips options={PAYMENT_METHODS} value={method} onChange={setMethod} label="Moyen de paiement" />
              <TextField label="Numéro Mobile Money à débiter" value={phone} onChangeText={setPhone} keyboardType="phone-pad" hint="Ce numéro n’est conservé que masqué." />
              {error && <Banner>{error}</Banner>}
              <Button
                title={view === 'failed' ? 'Réessayer' : error?.startsWith('La connexion') ? 'Relancer' : `Payer${quote.data ? ` ${money(quote.data.passengerPaysXof)}` : ''}`}
                onPress={pay}
                loading={busy}
                disabled={expired}
              />
              <Body small muted>Ta validation sur le téléphone peut être demandée par ton opérateur. Le montant est conservé en sécurité jusqu’à la fin du trajet.</Body>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
