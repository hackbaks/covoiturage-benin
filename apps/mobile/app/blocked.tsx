import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { View } from 'react-native';
import { apiErrorMessage, listBlocks, unblockUser } from '../src/api';
import { displayName } from '../src/lib/format';
import { Banner, Body, Button, Card, Empty, Screen } from '../src/ui/kit';
import { QueryView } from '../src/ui/QueryView';

export default function Blocked() {
  const qc = useQueryClient();
  const query = useQuery({ queryKey: ['blocks'], queryFn: listBlocks });
  const unblock = useMutation({ mutationFn: unblockUser, onSuccess: () => qc.invalidateQueries({ queryKey: ['blocks'] }) });

  return (
    <Screen>
      {unblock.isError && <Banner>{apiErrorMessage(unblock.error)}</Banner>}
      <QueryView query={query}>
        {(blocks) =>
          blocks.length === 0 ? (
            <Empty title="Personne n’est bloqué" text="Tu peux bloquer quelqu’un depuis un signalement." />
          ) : (
            <View style={{ gap: 12 }}>
              {blocks.map((b) => (
                <Card key={b.blockedId}>
                  <Body>{displayName(b.blocked, 'Utilisateur')}</Body>
                  <Button title="Débloquer" variant="secondary" onPress={() => unblock.mutate(b.blockedId)} loading={unblock.isPending && unblock.variables === b.blockedId} />
                </Card>
              ))}
            </View>
          )
        }
      </QueryView>
    </Screen>
  );
}
