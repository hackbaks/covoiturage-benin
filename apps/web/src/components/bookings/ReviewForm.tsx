'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, Chips } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Banner, Body, H1, H2, Screen } from '@/components/ui/kit';
import { rateBooking, reservationDetail } from '@/lib/endpoints-features';
import { ApiError, errorMessage } from '@/lib/errors';
import { useMe } from '@/lib/queries';
import { criteriaFor, reviewInput, STARS, type Criterion } from '@/lib/review';

function Rating({ title, value, onChange }: { title: string; value: number; onChange: (n: number) => void }) {
  return (
    <>
      <Body>{title}</Body>
      <Chips options={STARS} value={value} onChange={onChange} label={title} />
    </>
  );
}

/** Évaluation d'un trajet terminé (jumeau de app/review/[bookingId].tsx du mobile) : note globale, critères facultatifs, commentaire. */
export function ReviewForm({ bookingId }: { bookingId: string }) {
  const router = useRouter();
  const qc = useQueryClient();
  const me = useMe().data;
  const booking = useQuery({ queryKey: ['reservation', bookingId], queryFn: () => reservationDetail(bookingId) });
  const [rating, setRating] = useState(0);
  const [scores, setScores] = useState<Partial<Record<Criterion, number>>>({});
  const [comment, setComment] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const check = reviewInput(rating, scores, comment);
    if (!check.ok) return setError(check.error);
    setBusy(true);
    setError(null);
    try {
      await rateBooking(bookingId, check.input);
      await Promise.all([qc.invalidateQueries({ queryKey: ['reservation', bookingId] }), qc.invalidateQueries({ queryKey: ['reservations'] })]);
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError && err.status === 409 ? errorMessage(err, 'Tu as déjà évalué ce trajet.') : errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Screen>
        <H1>Merci !</H1>
        <Body>Ton avis aide les autres membres. Un commentaire n’est publié qu’après vérification par l’équipe.</Body>
        <Button title="Fermer" onClick={() => router.back()} />
      </Screen>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Screen>
        <H1>Comment s’est passé le trajet ?</H1>
        <QueryView query={booking}>
          {(b) => (
            <>
              <Body muted>
                {b.trip.originLabel} → {b.trip.destinationLabel}
              </Body>
              <Rating title="Note globale" value={rating} onChange={setRating} />
              <H2>Détails (facultatif)</H2>
              {criteriaFor(b.driver.id === me?.id).map((c) => (
                <Rating key={c.key} title={c.label} value={scores[c.key] ?? 0} onChange={(n) => setScores((s) => ({ ...s, [c.key]: n }))} />
              ))}
              <div className="ui-field">
                <label htmlFor="review-comment" className="ui-field__label">
                  Commentaire (facultatif)
                </label>
                <textarea id="review-comment" className="ui-input ui-textarea" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={500} rows={4} aria-describedby="review-comment-hint" />
                <p id="review-comment-hint" className="ui-field__hint">
                  Reste factuel et poli. Ne mets ni numéro de téléphone ni adresse.
                </p>
              </div>
              {error ? <Banner>{error}</Banner> : null}
              <Button type="submit" title="Envoyer mon avis" loading={busy} />
            </>
          )}
        </QueryView>
      </Screen>
    </form>
  );
}
