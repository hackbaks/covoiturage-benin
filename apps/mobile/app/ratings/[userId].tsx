import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { apiErrorMessage, disputeRating, ratingSummary, userRatings } from '../../src/api';
import type { RatingItem } from '../../src/api/types';
import { useAuth } from '../../src/auth/store';
import { formatDate } from '../../src/lib/datetime';
import { formatRating } from '../../src/lib/format';
import { CRITERIA_LABELS } from '../../src/lib/labels';
import { KeyValue } from '../../src/ui/extras';
import { Badge, Banner, Body, Button, Card, Empty, H1, H2, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { withUuidParams } from '../../src/ui/InvalidLink';

const MIN_REASON = 5;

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
    onError: (e) => setMessage({ tone: 'bad', text: apiErrorMessage(e) }),
  });
  return (
    <Card>
      <Badge text={`${r.rating}/5 · ${r.fromRole === 'DRIVER' ? 'conducteur' : 'passager'}`} tone={r.rating >= 4 ? 'good' : r.rating >= 3 ? 'warn' : 'bad'} />
      <Body muted small>{r.authorFirstName ?? 'Membre'} · {formatDate(r.createdAt)}</Body>
      {r.comment ? <Body>« {r.comment} »</Body> : <Body muted small>Aucun commentaire publié.</Body>}
      {message && <Banner tone={message.tone}>{message.text}</Banner>}
      {mine && !open && !message && <Button title="Contester cette évaluation" variant="secondary" onPress={() => setOpen(true)} />}
      {open && (
        <>
          <TextField label="Pourquoi contestes-tu cette évaluation ?" value={reason} onChangeText={setReason} multiline maxLength={300} hint={`Au moins ${MIN_REASON} caractères. Reste factuel.`} />
          <Button title="Envoyer la contestation" onPress={() => dispute.mutate()} loading={dispute.isPending} disabled={reason.trim().length < MIN_REASON} />
        </>
      )}
    </Card>
  );
}

/** Évaluations d'un membre : note moyenne, critères, avis ; le membre peut contester les siennes. */
function Ratings() {
  const { userId } = useLocalSearchParams<{ userId: string }>();
  const me = useAuth((s) => s.user);
  const qc = useQueryClient();
  const summary = useQuery({ queryKey: ['rating-summary', userId], queryFn: () => ratingSummary(userId) });
  const list = useQuery({ queryKey: ['ratings', userId], queryFn: () => userRatings(userId) });
  const mine = me?.id === userId;
  return (
    <Screen>
      <H1>Évaluations</H1>
      <QueryView query={summary}>
        {(s) => (
          <Card accessibilityLabel="Note moyenne">
            <H2>{formatRating(s.average, s.count)}</H2>
            {Object.entries(s.criteria).filter(([, v]) => v !== null).map(([k, v]) => <KeyValue key={k} label={CRITERIA_LABELS[k] ?? k} value={`${(v as number).toFixed(1).replace('.', ',')}/5`} />)}
          </Card>
        )}
      </QueryView>
      <QueryView query={list}>
        {(page) =>
          page.items.length === 0 ? (
            <Empty title="Aucune évaluation" text="Les avis apparaissent après les trajets réalisés." />
          ) : (
            <View style={{ gap: 12 }}>{page.items.map((r) => <RatingCard key={r.id} r={r} mine={mine} onDone={() => void qc.invalidateQueries({ queryKey: ['ratings', userId] })} />)}</View>
          )
        }
      </QueryView>
    </Screen>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(Ratings, ['userId'], []);
