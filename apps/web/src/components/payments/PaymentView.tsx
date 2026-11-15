'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button, ButtonLink, Chips, TextField } from '@/components/ui/controls';
import { DemoBanner, KeyValue } from '@/components/ui/extras';
import { QueryView } from '@/components/ui/QueryView';
import { Banner, Body, Card, H1, H2, Screen } from '@/components/ui/kit';
import { useCountdown } from '@/components/ui/useCountdown';
import type { PaymentMethod, PaymentOutcome } from '@/lib/api-types';
import { formatCountdown } from '@/lib/countdown';
import { formatDateTime } from '@/lib/datetime';
import { getPayment, getQuote, processPayment, reservationDetail } from '@/lib/endpoints-features';
import { ApiError, errorMessage } from '@/lib/errors';
import { formatXof } from '@/lib/format';
import { attemptAfter, isValidPayPhone, methodLabel, outcomeFromPayment, PAYMENT_METHODS, PENDING_POLL_MS, viewOf, type Attempt } from '@/lib/payment';
import { clearAttempt, loadAttempt, saveAttempt } from '@/lib/payment-attempt';
import { useMe } from '@/lib/queries';

/** Pas de réponse exploitable (navigateur hors ligne : 0 ; serveur injoignable ou trop lent : 502, 504) : le paiement a peut-être abouti. */
const OUTCOME_UNKNOWN = new Set([0, 502, 504]);
const NETWORK_CUT = 'La connexion a été coupée. Vérifie ton réseau puis appuie sur « Relancer » : tu ne seras pas débité(e) deux fois.';

/** Attente de la confirmation du client sur son téléphone : ni débité ni échoué, l'écran se met à jour tout seul au règlement. */
export function PaymentWaiting({ outcome, remaining, bookingId }: { outcome: PaymentOutcome; remaining: number | null; bookingId: string }) {
  return (
    <>
      <H1>Confirme le paiement</H1>
      <Banner tone="warn">
        Une demande de confirmation a été envoyée à ton téléphone{outcome.payerPhoneMasked ? ` (${outcome.payerPhoneMasked})` : ''}. Valide-la avec ton code {methodLabel(outcome.method)}.
      </Banner>
      <Card as="section">
        <KeyValue label="Montant" value={formatXof(outcome.amounts.passengerPaysXof)} strong />
        <KeyValue label="Moyen de paiement" value={methodLabel(outcome.method)} />
      </Card>
      <p role="status" aria-live="polite" className="ui-body">
        En attente de ta confirmation… cet écran se met à jour tout seul.
      </p>
      <Body muted small>
        Ne ferme pas cet écran tant que tu n’as pas validé. Tu ne seras pas débité(e) deux fois, et si la demande n’aboutit pas, rien n’est prélevé.
        {remaining !== null && remaining > 0 ? ` Il te reste ${formatCountdown(remaining)} pour confirmer.` : ''}
      </Body>
      <ButtonLink href={`/app/reservation/${bookingId}`} title="Voir ma réservation" variant="secondary" />
    </>
  );
}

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
      // Échec confirmé : nouvelle clé. En attente de confirmation du client : on GARDE la clé (un rechargement ou une relance ne débite pas deux fois).
      if (res.status === 'FAILED' || res.status === 'PENDING') saveAttempt(store, bookingId, next);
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

  // Paiement en attente de confirmation sur le téléphone : on relit le paiement jusqu'à son règlement (webhook ou rapprochement côté serveur).
  const watch = useQuery({ queryKey: ['payment-wait', outcome?.paymentId], queryFn: () => getPayment(outcome!.paymentId), enabled: view === 'waiting', refetchInterval: PENDING_POLL_MS });
  useEffect(() => {
    if (view !== 'waiting' || !watch.data || watch.data.status === 'PENDING') return;
    const settled = outcomeFromPayment(watch.data);
    setOutcome(settled);
    const next = attemptAfter(attempt, settled);
    setAttempt(next);
    if (settled.status === 'FAILED') saveAttempt(store, bookingId, next);
    else clearAttempt(store, bookingId);
    void qc.invalidateQueries({ queryKey: ['reservation', bookingId] });
    void qc.invalidateQueries({ queryKey: ['reservations'] });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watch.data, view]);

  return (
    <Screen>
      <DemoBanner />
      <QueryView query={booking}>
        {(b) => {
          if (view === 'waiting' && outcome) return <PaymentWaiting outcome={outcome} remaining={remaining} bookingId={b.id} />;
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
