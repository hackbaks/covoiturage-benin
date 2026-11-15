'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, H1, H2, Row, Screen } from '@/components/ui/kit';
import { formatDateTime } from '@/lib/datetime';
import { getIncident, sendIncidentMessage } from '@/lib/endpoints-pending';
import { errorMessage } from '@/lib/errors';
import { INCIDENT_CATEGORIES, INCIDENT_SEVERITIES, INCIDENT_STATUS_LABELS, incidentTone } from '@/lib/labels';

/** Suivi d'un signalement : statut, résolution et échanges avec l'équipe (jumeau de app/incident/[id].tsx). */
export function IncidentDetail({ id }: { id: string }) {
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
    onError: (e) => setError(errorMessage(e)),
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
            <Body muted small>
              Envoyé le {formatDateTime(i.createdAt)}
            </Body>
            <Card as="section">
              <Body>{i.description}</Body>
            </Card>
            {i.status === 'RESOLVED' ? <Banner tone="good">{i.resolution ?? 'Ce signalement est résolu.'}</Banner> : null}

            <H2>Échanges avec l’équipe</H2>
            {(i.messages ?? []).length === 0 ? (
              <Body muted>Aucun message pour l’instant. L’équipe te répondra ici.</Body>
            ) : (
              <section className="ui-screen" aria-label="Échanges avec l’équipe">
                {(i.messages ?? []).map((m) => (
                  <Card key={m.id} as="article">
                    <Body small muted>
                      {m.authorRole === 'TEAM' ? 'Équipe' : 'Toi'} · {formatDateTime(m.createdAt)}
                    </Body>
                    <Body>{m.body}</Body>
                  </Card>
                ))}
              </section>
            )}
            {i.status !== 'RESOLVED' ? (
              <form
                className="ui-screen"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!body.trim()) return;
                  setError(null);
                  send.mutate();
                }}
              >
                <div className="ui-field">
                  <label htmlFor="incident-message" className="ui-field__label">
                    Ton message
                  </label>
                  <textarea id="incident-message" className="ui-input" rows={4} maxLength={1000} value={body} onChange={(e) => setBody(e.target.value)} />
                </div>
                {error ? <Banner>{error}</Banner> : null}
                <Button title="Envoyer" type="submit" loading={send.isPending} disabled={!body.trim()} />
              </form>
            ) : null}
          </>
        )}
      </QueryView>
    </Screen>
  );
}
