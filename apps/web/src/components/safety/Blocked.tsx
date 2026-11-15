'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/controls';
import { QueryView } from '@/components/ui/QueryView';
import { Banner, Body, Card, Empty, H1, Screen } from '@/components/ui/kit';
import { listBlocks, unblockUser } from '@/lib/endpoints';
import { errorMessage } from '@/lib/errors';
import { displayName } from '@/lib/format';

/** Personnes bloquées, avec déblocage (jumeau de app/blocked.tsx). */
export function Blocked() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['blocks'], queryFn: listBlocks });
  const unblock = useMutation({ mutationFn: unblockUser, onSuccess: () => qc.invalidateQueries({ queryKey: ['blocks'] }) });
  return (
    <Screen>
      <H1>Personnes bloquées</H1>
      {unblock.isError ? <Banner>{errorMessage(unblock.error)}</Banner> : null}
      <QueryView query={query}>
        {(blocks) =>
          blocks.length === 0 ? (
            <Empty title="Personne n’est bloqué" text="Tu peux bloquer quelqu’un depuis un signalement." />
          ) : (
            <section className="ui-screen" aria-label="Personnes bloquées">
              {blocks.map((b) => (
                <Card key={b.blockedId} as="article">
                  <Body>{displayName(b.blocked, 'Utilisateur')}</Body>
                  <Button title="Débloquer" variant="secondary" onClick={() => unblock.mutate(b.blockedId)} loading={unblock.isPending && unblock.variables === b.blockedId} />
                </Card>
              ))}
            </section>
          )
        }
      </QueryView>
    </Screen>
  );
}
