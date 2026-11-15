'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/controls';
import { KeyValue } from '@/components/ui/extras';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, Empty, H1, H2, Screen } from '@/components/ui/kit';
import type { RatingItem } from '@/lib/api-types';
import { formatDate } from '@/lib/datetime';
import { disputeRating, ratingSummary, userRatings } from '@/lib/endpoints-features';
import { errorMessage } from '@/lib/errors';
import { formatRating } from '@/lib/format';
import { CRITERIA_LABELS } from '@/lib/labels';
import { useMe } from '@/lib/queries';
import { canSendDispute, MIN_REASON, ratingBadge, ratingTone } from '@/lib/ratings';

function RatingCard({ r, mine, onDone }: { r: RatingItem; mine: boolean; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);
  const dispute = useMutation({
    mutationFn: () => disputeRating(r.id, reason.trim()),
    onSuccess: () => {
      setOpen(false);
      setMessage({ tone: 'good', text: 'Ta contestation est transmise à l’équipe de modération.' });
      onDone();
    },
    onError: (e) => setMessage({ tone: 'bad', text: errorMessage(e) }),
  });
  return (
    <Card as="article">
      <Badge text={ratingBadge(r)} tone={ratingTone(r.rating)} />
      <Body muted small>
        {r.authorFirstName ?? 'Membre'} · {formatDate(r.createdAt)}
      </Body>
      {r.comment ? <Body>« {r.comment} »</Body> : <Body muted small>Aucun commentaire publié.</Body>}
      {message ? <Banner tone={message.tone}>{message.text}</Banner> : null}
      {mine && !open && !message ? <Button title="Contester cette évaluation" variant="secondary" onClick={() => setOpen(true)} /> : null}
      {open ? (
        <form
          className="ui-screen"
          onSubmit={(e) => {
            e.preventDefault();
            if (canSendDispute(reason)) dispute.mutate();
          }}
        >
          <div className="ui-field">
            <label htmlFor={`dispute-${r.id}`} className="ui-field__label">
              Pourquoi contestes-tu cette évaluation ?
            </label>
            <textarea id={`dispute-${r.id}`} className="ui-input" rows={3} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} aria-describedby={`dispute-${r.id}-hint`} />
            <p id={`dispute-${r.id}-hint`} className="ui-field__hint">{`Au moins ${MIN_REASON} caractères. Reste factuel.`}</p>
          </div>
          <Button title="Envoyer la contestation" type="submit" loading={dispute.isPending} disabled={!canSendDispute(reason)} />
        </form>
      ) : null}
    </Card>
  );
}

/** Évaluations d'un membre : note moyenne, critères, avis ; le membre peut contester les siennes (jumeau de app/ratings/[userId].tsx). */
export function Ratings({ userId }: { userId: string }) {
  const me = useMe();
  const qc = useQueryClient();
  const summary = useQuery({ queryKey: ['rating-summary', userId], queryFn: () => ratingSummary(userId) });
  const list = useQuery({ queryKey: ['ratings', userId], queryFn: () => userRatings(userId) });
  const mine = me.data?.id === userId;
  return (
    <Screen>
      <H1>Évaluations</H1>
      <QueryView query={summary}>
        {(s) => (
          <Card as="section">
            <H2>{formatRating(s.average, s.count)}</H2>
            {Object.entries(s.criteria)
              .filter(([, v]) => v !== null)
              .map(([k, v]) => (
                <KeyValue key={k} label={CRITERIA_LABELS[k] ?? k} value={`${(v as number).toFixed(1).replace('.', ',')}/5`} />
              ))}
          </Card>
        )}
      </QueryView>
      <QueryView query={list}>
        {(page) =>
          page.items.length === 0 ? (
            <Empty title="Aucune évaluation" text="Les avis apparaissent après les trajets réalisés." />
          ) : (
            <section className="ui-screen" aria-label="Avis">
              {page.items.map((r) => (
                <RatingCard key={r.id} r={r} mine={mine} onDone={() => void qc.invalidateQueries({ queryKey: ['ratings', userId] })} />
              ))}
            </section>
          )
        }
      </QueryView>
    </Screen>
  );
}
