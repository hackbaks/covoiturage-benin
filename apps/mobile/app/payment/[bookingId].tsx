import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { apiErrorMessage, getPayment, getQuote, httpStatus, processPayment, reservationDetail } from '../../src/api';
import type { PaymentMethod, PaymentOutcome } from '../../src/api/types';
import { useAuth } from '../../src/auth/store';
import { formatCountdown } from '../../src/lib/countdown';
import { formatDateTime } from '../../src/lib/datetime';
import { formatXof } from '../../src/lib/format';
import { Attempt, attemptAfter, isValidPayPhone, methodLabel, PAYMENT_METHODS, PENDING_POLL_MS, startAttempt, viewOf } from '../../src/lib/payment';
import { DemoBanner, KeyValue } from '../../src/ui/extras';
import { Banner, Body, Button, Card, Chips, H1, H2, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { useCountdown } from '../../src/ui/useCountdown';
import { withUuidParams } from '../../src/ui/InvalidLink';

/**
 * Paiement Mobile Money d'une réservation. Écran transactionnel : aucune animation d'entrée.
 * Une clé `Idempotency-Key` est générée pour chaque tentative et conservée pour les relances (coupure réseau) ; seul un échec
 * confirmé par le serveur ouvre une NOUVELLE tentative avec une nouvelle clé.
 */
function Payment() {
  const { bookingId } = useLocalSearchParams<{ bookingId: string }>();
  const qc = useQueryClient();
  const user = useAuth((s) => s.user);
  const booking = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) });
  const quote = useQuery({ queryKey: ['quote', booking.data?.tripId, booking.data?.seats], queryFn: () => getQuote(booking.data!.tripId, booking.data!.seats), enabled: !!booking.data });
  const [method, setMethod] = useState<PaymentMethod>('MTN_MOMO');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [attempt, setAttempt] = useState<Attempt>(() => startAttempt());
  const [sent, setSent] = useState<PaymentOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Validation du client en attente : on interroge le statut jusqu'à l'issue (confirmée ou refusée). Jamais de second débit.
  const waiting = sent?.status === 'PENDING';
  const polled = useQuery({
    queryKey: ['payment', sent?.paymentId], queryFn: () => getPayment(sent!.paymentId), enabled: waiting,
    refetchInterval: (q) => (q.state.data && q.state.data.status !== 'PENDING' ? false : PENDING_POLL_MS),
  });
  const outcome: PaymentOutcome | null = sent && polled.data && polled.data.status !== 'PENDING'
    ? { ...sent, status: polled.data.status, failureReason: polled.data.failureReason, bookingStatus: polled.data.status === 'HELD' ? 'PENDING' : sent.bookingStatus }
    : sent;
  useEffect(() => {
    if (sent && outcome && outcome.status !== sent.status) {
      setAttempt((cur) => attemptAfter(cur, outcome));
      void qc.invalidateQueries({ queryKey: ['reservation', bookingId] });
      void qc.invalidateQueries({ queryKey: ['bookings'] });
    }
  }, [sent, outcome?.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const remaining = useCountdown(booking.data?.status === 'AWAITING_PAYMENT' ? booking.data.expiresAt : null);

  async function pay() {
    if (!isValidPayPhone(phone)) return setError('Numéro Mobile Money invalide. Exemple : +229 01 97 00 00 00');
    setBusy(true);
    setError(null);
    try {
      const res = await processPayment(attempt.key, { bookingId, method, phone: phone.trim() });
      setSent(res);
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
          if (view === 'pending' && outcome) {
            return (
              <>
                <H1>Validation en attente</H1>
                <Banner tone="warn">Valide le paiement sur ton téléphone (code ou message de {methodLabel(outcome.method)}). Cet écran se met à jour tout seul : ne repaie pas.</Banner>
                <Card>
                  <KeyValue label="Montant" value={formatXof(outcome.amounts.passengerPaysXof)} strong />
                  <KeyValue label="Moyen de paiement" value={`${methodLabel(outcome.method)}${outcome.payerPhoneMasked ? ` · ${outcome.payerPhoneMasked}` : ''}`} />
                </Card>
                <Body small muted>Si tu ne valides pas à temps, rien n’est débité et tu pourras réessayer.</Body>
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

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(Payment, ['bookingId'], []);
