'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Button, ButtonLink, Chips, TextField } from '@/components/ui/controls';
import { DemoBanner, KeyValue } from '@/components/ui/extras';
import { QueryView } from '@/components/ui/QueryView';
import { Banner, Body, Card, H1, H2, Screen } from '@/components/ui/kit';
import { useCountdown } from '@/components/ui/useCountdown';
import type { PaymentMethod, PaymentOutcome } from '@/lib/api-types';
import { formatCountdown } from '@/lib/countdown';
import { formatDateTime } from '@/lib/datetime';
import { getQuote, processPayment, reservationDetail } from '@/lib/endpoints-features';
import { ApiError, errorMessage } from '@/lib/errors';
import { formatXof } from '@/lib/format';
import { attemptAfter, isValidPayPhone, methodLabel, PAYMENT_METHODS, viewOf, type Attempt } from '@/lib/payment';
import { clearAttempt, loadAttempt, saveAttempt } from '@/lib/payment-attempt';
import { useMe } from '@/lib/queries';

/** Pas de réponse exploitable (navigateur hors ligne : 0 ; serveur injoignable ou trop lent : 502, 504) : le paiement a peut-être abouti. */
const OUTCOME_UNKNOWN = new Set([0, 502, 504]);
const NETWORK_CUT = 'La connexion a été coupée. Vérifie ton réseau puis appuie sur « Relancer » : tu ne seras pas débité(e) deux fois.';

/**
 * Paiement Mobile Money d'une réservation (jumeau de app/payment/[bookingId].tsx du mobile). Écran transactionnel : aucune animation.
 * Une clé `Idempotency-Key` est générée pour chaque tentative et conservée pour les relances (coupure réseau, rechargement de la page) ;
 * seul un échec confirmé par le serveur ouvre une NOUVELLE tentative avec une nouvelle clé.
 */
export function PaymentView({ bookingId }: { bookingId: string }) {
  const qc = useQueryClient();
  const me = useMe().data;
  const booking = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) });
  const quote = useQuery({ queryKey: ['quote', booking.data?.tripId, booking.data?.seats], queryFn: () => getQuote(booking.data!.tripId, booking.data!.seats), enabled: !!booking.data });
  const [method, setMethod] = useState<PaymentMethod>('MTN_MOMO');
  const [phone, setPhone] = useState(me?.phone ?? '');
  const [attempt, setAttempt] = useState<Attempt>(() => loadAttempt(typeof window === 'undefined' ? undefined : window.sessionStorage, bookingId));
  const [outcome, setOutcome] = useState<PaymentOutcome | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const remaining = useCountdown(booking.data?.status === 'AWAITING_PAYMENT' ? booking.data.expiresAt : null);
  const store = typeof window === 'undefined' ? undefined : window.sessionStorage;

  async function pay() {
    if (!isValidPayPhone(phone)) return setError('Numéro Mobile Money invalide. Exemple : +229 01 97 00 00 00');
    setBusy(true);
    setError(null);
    try {
      const res = await processPayment(attempt.key, { bookingId, method, phone: phone.trim() });
      setOutcome(res);
      const next = attemptAfter(attempt, res); // échec confirmé : nouvelle clé pour « Réessayer »
      setAttempt(next);
      if (res.status === 'FAILED') saveAttempt(store, bookingId, next);
      else clearAttempt(store, bookingId); // réglé (confirmé ou remboursé) : plus rien à relancer
      void qc.invalidateQueries({ queryKey: ['reservation', bookingId] });
      void qc.invalidateQueries({ queryKey: ['reservations'] });
    } catch (e) {
      // Pas de réponse (réseau coupé) : le paiement a peut-être abouti. On GARDE la clé : relancer ne débite pas deux fois.
      setError(e instanceof ApiError && OUTCOME_UNKNOWN.has(e.status) ? NETWORK_CUT : errorMessage(e));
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
                <H1>Paiement confirmé</H1>
                <Banner tone="good">Ton paiement de {formatXof(outcome.amounts.passengerPaysXof)} est en sécurité. Le conducteur va répondre à ta demande.</Banner>
                <Card as="section">
                  <KeyValue label="Montant" value={formatXof(outcome.amounts.passengerPaysXof)} strong />
                  <KeyValue label="Moyen de paiement" value={`${methodLabel(outcome.method)}${outcome.payerPhoneMasked ? ` · ${outcome.payerPhoneMasked}` : ''}`} />
                </Card>
                <ButtonLink href={`/app/recu/${outcome.paymentId}`} title="Voir le reçu" variant="secondary" />
                <ButtonLink href={`/app/reservation/${b.id}`} title="Voir ma réservation" />
              </>
            );
          }
          if (view === 'refunded' && outcome) {
            return (
              <>
                <H1>Paiement remboursé</H1>
                <Banner tone="warn">{outcome.failureReason ?? 'La réservation n’était plus ouverte : tu seras remboursé(e).'}</Banner>
                <ButtonLink href="/app/reservations" title="Retour à mes réservations" />
              </>
            );
          }
          if (b.status !== 'AWAITING_PAYMENT') {
            return (
              <>
                <H1>Paiement</H1>
                <Banner tone="warn">Cette réservation n’attend plus de paiement.</Banner>
                <ButtonLink href={`/app/reservation/${b.id}`} title="Voir ma réservation" />
              </>
            );
          }
          return (
            <>
              <H1>Payer ma réservation</H1>
              <Body>
                {b.trip.originLabel} → {b.trip.destinationLabel}
              </Body>
              <Body muted>
                {formatDateTime(b.trip.departureAt)} · {b.seats} place{b.seats > 1 ? 's' : ''}
              </Body>

              {remaining !== null ? (
                <Banner tone={expired ? 'bad' : 'warn'}>
                  {expired ? 'Le délai de paiement est dépassé : refais ta demande de réservation.' : `Tu as encore ${formatCountdown(remaining)} pour payer. Passé ce délai, la demande expire sans rien débiter.`}
                </Banner>
              ) : null}

              <QueryView query={quote}>
                {(q) => (
                  <Card as="section">
                    <H2>Montant</H2>
                    <KeyValue label={`${formatXof(q.priceXof)} × ${q.seats} place${q.seats > 1 ? 's' : ''}`} value={formatXof(q.subtotalXof)} />
                    {q.commission.chargedTo === 'PASSENGER' ? <KeyValue label="Commission" value={formatXof(q.commissionXof)} /> : null}
                    <KeyValue strong label="Total à payer" value={formatXof(q.passengerPaysXof)} />
                  </Card>
                )}
              </QueryView>

              {view === 'failed' ? <Banner>{outcome?.failureReason ?? 'Le paiement n’a pas abouti.'} Rien n’a été débité : tu peux réessayer.</Banner> : null}

              <Body>Moyen de paiement</Body>
              <Chips options={PAYMENT_METHODS} value={method} onChange={setMethod} label="Moyen de paiement" />
              <TextField label="Numéro Mobile Money à débiter" value={phone} onChange={(e) => setPhone(e.target.value)} type="tel" inputMode="tel" autoComplete="tel" hint="Ce numéro n’est conservé que masqué." />
              {error ? <Banner>{error}</Banner> : null}
              <Button
                title={view === 'failed' ? 'Réessayer' : error === NETWORK_CUT ? 'Relancer' : `Payer${quote.data ? ` ${formatXof(quote.data.passengerPaysXof)}` : ''}`}
                onClick={() => void pay()}
                loading={busy}
                disabled={expired}
              />
              <Body small muted>
                Ta validation sur le téléphone peut être demandée par ton opérateur. Le montant est conservé en sécurité jusqu’à la fin du trajet.
              </Body>
              <Link href={`/app/reservation/${b.id}`}>Revenir à ma réservation</Link>
            </>
          );
        }}
      </QueryView>
    </Screen>
  );
}
