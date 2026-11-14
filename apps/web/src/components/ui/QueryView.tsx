'use client';

import type { UseQueryResult } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { errorMessage } from '@/lib/errors';
import { Button } from './controls';
import { Banner, Loading } from './kit';

/**
 * État d'une requête : chargement, erreur avec « Réessayer », ou contenu (jumeau de QueryView du mobile).
 * Une erreur de rafraîchissement n'efface pas les données déjà affichées : elles restent lisibles.
 */
export function QueryView<T>({ query, children }: { query: UseQueryResult<T>; children: (data: T) => ReactNode }) {
  if (query.data !== undefined) {
    return (
      <>
        {query.isError ? <Banner tone="warn">Mise à jour impossible pour le moment. Les informations affichées peuvent être anciennes.</Banner> : null}
        {children(query.data)}
      </>
    );
  }
  if (query.isPending) return <Loading />;
  return (
    <div className="ui-screen">
      <Banner>{errorMessage(query.error)}</Banner>
      <Button title="Réessayer" variant="secondary" onClick={() => void query.refetch()} loading={query.isFetching} />
    </div>
  );
}
