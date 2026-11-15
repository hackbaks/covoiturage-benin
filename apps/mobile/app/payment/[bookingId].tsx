import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { apiErrorMessage, getPayment, getQuote, httpStatus, processPayment, reservationDetail } from '../../src/api';
import type { PaymentMethod, PaymentOutcome } from '../../src/api/types';
import { useAuth } from '../../src/auth/store';
import { formatCountdown } from '../../src/lib/countdown';
import { formatDateTime } from '../../src/lib/datetime';
import { formatXof } from '../../src/lib/format';
import { Attempt, attemptAfter, isValidPayPhone, methodLabel, outcomeFromPayment, PAYMENT_METHODS, PENDING_POLL_MS, startAttempt, viewOf } from '../../src/lib/payment';
import { DemoBanner, KeyValue } from '../../src/ui/extras';
import { Banner, Body, Button, Card, Chips, H1, H2, Screen, TextField } from '../../src/ui/kit';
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
  const booking = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) });
  const quote = useQuery({ queryKey: ['quote', booking.data?.tripId, booking.data?.seats], queryFn: () => getQuote(booking.data!.tripId, booking.data!.seats), enabled: !!booking.data });
  const [method, setMethod] = useState<PaymentMethod>('MTN_MOMO');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [attempt, setAttempt] = useState<Attempt>(() => startAttempt());
  const [outcome, setOutcome] = useState<PaymentOutcome | null>(null);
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

  // Paiement en attente de confirmation sur le téléphone : on relit le paiement jusqu'à son règlement (webhook ou rapprochement côté serveur).
  const watch = useQuery({ queryKey: ['payment-wait', outcome?.paymentId], queryFn: () => getPayment(outcome!.paymentId), enabled: view === 'waiting', refetchInterval: PENDING_POLL_MS });
  useEffect(() => {
    if (view !== 'waiting' || !watch.data || watch.data.status === 'PENDING') return;
    const settled = outcomeFromPayment(watch.data);
    setOutcome(settled);
    setAttempt((cur) => attemptAfter(cur, settled));
    void qc.invalidateQueries({ queryKey: ['reservation', bookingId] });
    void qc.invalidateQueries({ queryKey: ['bookings'] });
    void qc.invalidateQueries({ queryKey: ['reservations'] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch.data, view]);

  return (
    <Screen>
      <DemoBanner />
      <QueryView query={booking}>
        {(b) => {
          if (view === 'waiting' && outcome) {
            return (
              <>
                <H1>Confirme le paiement</H1>
                <Banner tone="warn">
                  Une demande de confirmation a été envoyée à ton téléphone{outcome.payerPhoneMasked ? ` (${outcome.payerPhoneMasked})` : ''}. Valide-la avec ton code {methodLabel(outcome.method)}.
                </Banner>
                <Card>
                  <KeyValue label="Montant" value={formatXof(outcome.amounts.passengerPaysXof)} strong />
                  <KeyValue label="Moyen de paiement" value={methodLabel(outcome.method)} />
                </Card>
                <Body>En attente de ta confirmation… cet écran se met à jour tout seul.</Body>
                <Body small muted>
                  Ne ferme pas cet écran tant que tu n’as pas validé. Tu ne seras pas débité(e) deux fois, et si la demande n’aboutit pas, rien n’est prélevé.
                  {remaining !== null && remaining > 0 ? ` Il te reste ${formatCountdown(remaining)} pour confirmer.` : ''}
                </Body>
                <Button title="Voir ma réservation" variant="secondary" onPress={() => router.replace({ pathname: '/booking/[id]', params: { id: b.id } })} />
              </>
            );
          }
          if (view === 'confirmed' && outcome) {
            return (
              <>
                <H1>Paiement confirmé</H1>
                <Banner tone="good">Ton paiement de {formatXof(outcome.amounts.passengerPaysXof)} est en sécurité. Le conducteur va répondre à ta demande.</Banner>
                <Card>
                  <KeyValue label="Montant" value={formatXof(outcome.amounts.passengerPaysXof)} strong />
                  <KeyValue label="Moyen de paiement" value={`${methodLabel(outcome.method)}${outcome.payerPhoneMasked ? ` · ${outcome.payerPhoneMasked}` : ''}`} />
                </Card>
                <Button title="Voir le reçu" variant="secondary" onPress={() => router.push({ pathname: '/receipt/[paymentId]', params: { paymentId: outcome.paymentId } })} />
                <Button title="Voir ma réservation" onPress={() => router.replace({ pathname: '/booking/[id]', params: { id: b.id } })} />
              </>
            );
          }
          if (view === 'refunded' && outcome) {
            return (
              <>
                <H1>Paiement remboursé</H1>
                <Banner tone="warn">{outcome.failureReason ?? 'La réservation n’était plus ouverte : tu seras remboursé(e).'}</Banner>
                <Button title="Retour à mes réservations" onPress={() => router.replace('/(tabs)/bookings')} />
              </>
            );
          }
          if (b.status !== 'AWAITING_PAYMENT') {
            return (
              <>
                <H1>Paiement</H1>
                <Banner tone="warn">Cette réservation n’attend plus de paiement.</Banner>
                <Button title="Voir ma réservation" onPress={() => router.replace({ pathname: '/booking/[id]', params: { id: b.id } })} />
              </>
            );
          }
          return (
            <>
              <H1>Payer ma réservation</H1>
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
                    <KeyValue label={`${formatXof(q.priceXof)} × ${q.seats} place${q.seats > 1 ? 's' : ''}`} value={formatXof(q.subtotalXof)} />
                    {q.commission.chargedTo === 'PASSENGER' && <KeyValue label="Commission" value={formatXof(q.commissionXof)} />}
                    <KeyValue strong label="Total à payer" value={formatXof(q.passengerPaysXof)} />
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
                title={view === 'failed' ? 'Réessayer' : error?.startsWith('La connexion') ? 'Relancer' : `Payer${quote.data ? ` ${formatXof(quote.data.passengerPaysXof)}` : ''}`}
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
