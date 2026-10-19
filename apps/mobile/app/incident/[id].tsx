import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { apiErrorMessage, getIncident, sendIncidentMessage } from '../../src/api';
import { formatDateTime } from '../../src/lib/datetime';
import { INCIDENT_CATEGORIES, INCIDENT_SEVERITIES, INCIDENT_STATUS_LABELS, incidentTone } from '../../src/lib/labels';
import { Badge, Banner, Body, Button, Card, H1, H2, Row, Screen, TextField } from '../../src/ui/kit';
import { QueryView } from '../../src/ui/QueryView';
import { withUuidParams } from '../../src/ui/InvalidLink';

/** Suivi d'un signalement : statut, résolution et échanges avec l'équipe. */
function IncidentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['incident', id], queryFn: () => getIncident(id), refetchInterval: 30_000 });
  const [body, setBody] = useState('');
  const [error, setError] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: () => sendIncidentMessage(id, body.trim()),
    onSuccess: () => {
      setBody('');
      void qc.invalidateQueries({ queryKey: ['incident', id] });
    },
    onError: (e) => setError(apiErrorMessage(e)),
  });

  return (
    <Screen>
      <QueryView query={query}>
        {(i) => (
          <>
            <Row wrap>
              <Badge text={INCIDENT_STATUS_LABELS[i.status] ?? i.status} tone={incidentTone(i.status)} />
              <Badge text={`Gravité : ${INCIDENT_SEVERITIES.find((s) => s.value === i.severity)?.label ?? i.severity}`} tone="neutral" />
            </Row>
            <H1>{INCIDENT_CATEGORIES.find((c) => c.value === i.category)?.label ?? i.category}</H1>
            <Body muted small>Envoyé le {formatDateTime(i.createdAt)}</Body>
            <Card><Body>{i.description}</Body></Card>
            {i.status === 'RESOLVED' && <Banner tone="good">{i.resolution ?? 'Ce signalement est résolu.'}</Banner>}

            <H2>Échanges avec l’équipe</H2>
            {(i.messages ?? []).length === 0 ? (
              <Body muted>Aucun message pour l’instant. L’équipe te répondra ici.</Body>
            ) : (
              <View style={{ gap: 8 }}>
                {(i.messages ?? []).map((m) => (
                  <Card key={m.id} accessibilityLabel={`${m.authorRole === 'TEAM' ? 'Équipe' : 'Toi'} : ${m.body}`}>
                    <Body small muted>{m.authorRole === 'TEAM' ? 'Équipe' : 'Toi'} · {formatDateTime(m.createdAt)}</Body>
                    <Body>{m.body}</Body>
                  </Card>
                ))}
              </View>
            )}
            {i.status !== 'RESOLVED' && (
              <>
                <TextField label="Ton message" value={body} onChangeText={setBody} multiline maxLength={1000} />
                {error && <Banner>{error}</Banner>}
                <Button title="Envoyer" onPress={() => { setError(null); send.mutate(); }} loading={send.isPending} disabled={!body.trim()} />
              </>
            )}
          </>
        )}
      </QueryView>
    </Screen>
  );
}

/** Lien profond : les identifiants de la route doivent être des UUID, sinon « Lien invalide ». */
export default withUuidParams(IncidentDetail, ['id'], []);
