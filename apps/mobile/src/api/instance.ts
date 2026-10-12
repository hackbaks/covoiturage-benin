import { API_URL } from '../config';
import { ApiClient, createApiClient } from './client';
import { secureTokenStorage } from './secure-storage';

let client: ApiClient | null = null;
let onExpired: () => void = () => undefined;

/** L'état d'authentification s'abonne ici : le client HTTP n'a pas à connaître l'interface. */
export function setSessionExpiredListener(fn: () => void) {
  onExpired = fn;
}

/** Client unique, créé à la première utilisation (aucun accès au coffre sécurisé à l'import). */
export function apiClient(): ApiClient {
  client ??= createApiClient({ baseURL: API_URL, storage: secureTokenStorage, onSessionExpired: () => onExpired() });
  return client;
}

/** Tests : remplace le client par un client simulé. */
export function setApiClientForTests(c: ApiClient | null) {
  client = c;
}
