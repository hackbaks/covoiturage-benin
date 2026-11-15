'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Body, Card, Empty, H1, Screen } from '@/components/ui/kit';
import { formatDateTime } from '@/lib/datetime';
import { listIncidents } from '@/lib/endpoints-pending';
import { shorten } from '@/lib/incident-form';
import { INCIDENT_CATEGORIES, INCIDENT_STATUS_LABELS, incidentTone } from '@/lib/labels';

const categoryLabel = (c: string) => INCIDENT_CATEGORIES.find((x) => x.value === c)?.label ?? c;

/** Mes signalements et leur état d'avancement (jumeau de app/incident/index.tsx). */
export function Incidents() {
  const query = useQuery({ queryKey: ['incidents'], queryFn: listIncidents });
  return (
    <Screen>
      <H1>Mes signalements</H1>
      <QueryView query={query}>
        {(items) =>
          items.length === 0 ? (
            <Empty title="Aucun signalement" text="Tu peux signaler un incident depuis une réservation confirmée." />
          ) : (
            <section className="ui-screen" aria-label="Mes signalements">
              {items.map((i) => (
                <Card key={i.id} as="article">
                  <Link href={`/app/incidents/${i.id}`} className="ui-tripcard" aria-label={`Signalement ${categoryLabel(i.category)}`}>
                    <Badge text={INCIDENT_STATUS_LABELS[i.status] ?? i.status} tone={incidentTone(i.status)} />
                    <Body>{categoryLabel(i.category)}</Body>
                    <Body muted small>
                      {shorten(i.description)}
                    </Body>
                    <Body muted small>
                      {formatDateTime(i.createdAt)}
                    </Body>
                  </Link>
                </Card>
              ))}
            </section>
          )
        }
      </QueryView>
      <ButtonLink href="/app/incidents/nouveau" title="Nouveau signalement" variant="secondary" />
    </Screen>
  );
}
