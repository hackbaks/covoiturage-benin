import type { QueryClient } from '@tanstack/react-query';
import { authCall } from './client';

/**
 * Ferme la session : révocation côté API puis cookies effacés par le serveur. Le cache de données est vidé :
 * les données d'un utilisateur ne doivent jamais rester visibles pour le suivant sur le même appareil.
 */
export async function signOut(queryClient: QueryClient, go: (path: string) => void, call: typeof authCall = authCall): Promise<void> {
  try {
    await call('/deconnexion');
  } catch {
    /* révocation au mieux : l'utilisateur est déconnecté localement dans tous les cas (cookies effacés par la route, sinon à l'expiration) */
  }
  queryClient.clear();
  go('/app/connexion');
}
