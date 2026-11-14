import { QueryClient } from '@tanstack/react-query';
import { isRetryable } from './errors';

/**
 * Réglages du cache de données (mêmes clés de requête que le mobile : ['me'], ['reputation', id]…).
 * Une réponse 4xx (refus, introuvable, session expirée) n'est jamais rejouée ; une panne réseau ou un 5xx l'est deux fois.
 */
export function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        refetchOnWindowFocus: true,
        retry: (count, error) => count < 2 && isRetryable(error),
      },
      mutations: { retry: false },
    },
  });
}
