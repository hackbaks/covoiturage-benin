'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { useState } from 'react';
import { Car, CirclePlus, Route, Wallet } from 'lucide-react';
import { Button, ButtonLink, MenuItem, MenuList } from '@/components/ui/controls';
import { Confirm } from '@/components/ui/Confirm';
import { QueryView } from '@/components/ui/QueryView';
import { Badge, Banner, Body, Card, Empty, H1, H2, Row, Screen } from '@/components/ui/kit';
import { formatDateTime, weekdaysLabel } from '@/lib/datetime';
import { myRecurring, myTrips, stopRecurring } from '@/lib/endpoints';
import { errorMessage } from '@/lib/errors';
import { TRIP_LABELS, tripTone, VERIFICATION_LABELS, verificationTone } from '@/lib/format';
import { useDriver } from '@/lib/queries';

/** Onglet « Conduire » (jumeau de app/(tabs)/drive.tsx du mobile) : dossier, raccourcis, prochains trajets, trajets réguliers. */
export function DriveHub() {
  const qc = useQueryClient();
  const driver = useDriver();
  const trips = useQuery({ queryKey: ['my-trips'], queryFn: () => myTrips(), enabled: !!driver.data });
  const rules = useQuery({ queryKey: ['recurring'], queryFn: myRecurring, enabled: !!driver.data });
  const [toStop, setToStop] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'good' | 'bad' | 'warn' } | null>(null);
  const stop = useMutation({
    mutationFn: stopRecurring,
    onSuccess: (r) => {
      setToStop(null);
      void qc.invalidateQueries({ queryKey: ['recurring'] });
      void qc.invalidateQueries({ queryKey: ['my-trips'] });
      void qc.invalidateQueries({ queryKey: ['driver-trips'] });
      setNotice(r.keptWithBookings ? { text: `Trajet régulier arrêté : ${r.keptWithBookings} départ(s) déjà réservé(s) restent actifs, annule-les toi-même si besoin.`, tone: 'warn' } : { text: 'Trajet régulier arrêté.', tone: 'good' });
    },
    onError: (e) => {
      setToStop(null);
      setNotice({ text: errorMessage(e), tone: 'bad' });
    },
  });

  const upcoming = (trips.data ?? []).filter((x) => x.status === 'SCHEDULED' || x.status === 'IN_PROGRESS').sort((a, b) => a.departureAt.localeCompare(b.departureAt));
  const active = (rules.data ?? []).filter((r) => r.active);

  return (
    <Screen>
      <H1>Conduire</H1>
      <QueryView query={driver}>
        {(d) =>
          !d ? (
            <Empty
              title="Partage tes trajets"
              text="Tu fais déjà un trajet régulier ? Propose tes places libres et partage les frais. Ton dossier est vérifié avant ta première publication."
              action={<ButtonLink href="/app/conduire/candidature" title="Devenir conducteur" />}
            />
          ) : (
            <>
              <Card as="section">
                <Link href="/app/conduire/candidature" className="ui-tripcard" aria-label="Voir mon dossier conducteur">
                  <Row wrap>
                    <H2>Mon dossier</H2>
                    <Badge text={d.suspended ? 'Suspendu' : VERIFICATION_LABELS[d.verificationStatus]} tone={d.suspended ? 'bad' : verificationTone(d.verificationStatus)} />
                  </Row>
                  {!d.eligibility.eligible ? d.eligibility.reasons.map((r) => <Body key={r} muted small>• {r}</Body>) : null}
                  {d.rejectionReason ? <Banner tone="warn">{d.rejectionReason}</Banner> : null}
                </Link>
              </Card>

              {d.eligibility.eligible ? <ButtonLink href="/app/conduire/trajets/nouveau" title="Proposer un trajet" icon={CirclePlus} /> : <Button title="Proposer un trajet" icon={CirclePlus} disabled />}
              <MenuList label="Espace conducteur">
                <MenuItem href="/app/conduire/trajets" title="Mes trajets et revenus" icon={Route} />
                <MenuItem href="/app/conduire/vehicules" title="Mes véhicules" icon={Car} />
                <MenuItem href="/app/reversements" title="Mes reversements" icon={Wallet} />
              </MenuList>
              {!d.eligibility.eligible ? <Body small muted>La publication est disponible dès que ton dossier est vérifié et complet.</Body> : null}
              {notice ? <Banner tone={notice.tone}>{notice.text}</Banner> : null}

              <H2>Mes prochains trajets</H2>
              {upcoming.length === 0 ? (
                <Body muted>Aucun trajet à venir.</Body>
              ) : (
                upcoming.map((x) => (
                  <Card key={x.id} as="article">
                    <Link href={`/app/conduire/trajet/${x.id}`} className="ui-tripcard" aria-label={`Trajet ${x.originLabel} vers ${x.destinationLabel}`}>
                      <Badge text={TRIP_LABELS[x.status]} tone={tripTone(x.status)} />
                      <Body>
                        {x.originLabel} → {x.destinationLabel}
                      </Body>
                      <Body muted>
                        {formatDateTime(x.departureAt)} · {x.seatsTotal - x.seatsAvailable}/{x.seatsTotal} place(s) réservée(s)
                      </Body>
                    </Link>
                  </Card>
                ))
              )}

              {active.length > 0 ? <H2>Trajets réguliers</H2> : null}
              {active.map((r) => (
                <Card key={r.id} as="article">
                  <Body>
                    {r.originLabel} → {r.destinationLabel}
                  </Body>
                  <Body muted>
                    {weekdaysLabel(r.weekdays)} · {r.departureTime}
                  </Body>
                  <Button title="Arrêter ce trajet régulier" variant="secondary" onClick={() => setToStop(r.id)} loading={stop.isPending && stop.variables === r.id} />
                </Card>
              ))}
              <Confirm open={toStop !== null} title="Arrêter ce trajet régulier ?" confirmLabel="Arrêter" cancelLabel="Garder" danger busy={stop.isPending} onConfirm={() => toStop && stop.mutate(toStop)} onCancel={() => setToStop(null)}>
                Les prochains départs sans réservation sont annulés.
              </Confirm>
            </>
          )
        }
      </QueryView>
    </Screen>
  );
}
