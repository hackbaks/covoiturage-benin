import type { UseQueryResult } from '@tanstack/react-query';
import { ReactNode } from 'react';
import { apiErrorMessage } from '../api';
import { Banner, Button, Loading } from './kit';
import { View } from 'react-native';
import { space } from './theme';

/**
 * Affiche l'état d'une requête : chargement, erreur avec « Réessayer », ou le contenu.
 * Une erreur de rafraîchissement n'efface pas les données déjà affichées (elles restent lisibles hors ligne).
 */
export function QueryView<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) {
    return (
      <>
        {query.isError && <Banner tone="warn">Mise à jour impossible pour le moment. Les informations affichées peuvent être anciennes.</Banner>}
        {children(query.data)}
      </>
    );
  }
  if (query.isPending) return <Loading />;
  return (
    <View style={{ gap: space.md }}>
      <Banner>{apiErrorMessage(query.error)}</Banner>
      <Button title="Réessayer" variant="secondary" onPress={() => void query.refetch()} loading={query.isFetching} />
    </View>
  );
}
