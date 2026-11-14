'use client';

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ButtonLink } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Body, Card, Empty, H1, Row, Screen } from '@/components/ui/kit';
import { listMyVehicles } from '@/lib/endpoints-features';
import { VEHICLE_VERIFICATION_LABELS, vehicleTone } from '@/lib/labels';

/** Mes véhicules et leur statut de vérification (jumeau de app/driver/vehicles.tsx du mobile). */
export function VehiclesList() {
  const query = useQuery({ queryKey: ['vehicles'], queryFn: listMyVehicles });
  return (
    <Screen>
      <H1>Mes véhicules</H1>
      <QueryView query={query}>
        {(list) =>
          list.length === 0 ? (
            <Empty title="Aucun véhicule" text="Ajoute ton véhicule avec des photos pour proposer des trajets." />
          ) : (
            <section className="ui-screen" aria-label="Mes véhicules">
              {list.map((v) => (
                <Card key={v.id} as="article">
                  <Link href={`/app/conduire/vehicule/${v.id}`} className="ui-tripcard" aria-label={`Véhicule ${v.brand} ${v.model}`}>
                    <Row wrap>
                      <Badge text={VEHICLE_VERIFICATION_LABELS[v.verification ?? 'PENDING']} tone={vehicleTone(v.verification ?? 'PENDING')} />
                      {v.active === false ? <Badge text="Désactivé" tone="neutral" /> : null}
                    </Row>
                    <Body>
                      {v.brand} {v.model} · {v.color}
                    </Body>
                    <Body muted small>
                      {v.plate} · {v.seats} place(s) passagers
                    </Body>
                  </Link>
                </Card>
              ))}
            </section>
          )
        }
      </QueryView>
      <ButtonLink href="/app/conduire/vehicules/nouveau" title="Ajouter un véhicule" />
    </Screen>
  );
}
