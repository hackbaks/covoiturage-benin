import * as SecureStore from 'expo-secure-store';
import type { StoredTokens, TokenStorage } from './client';

const ACCESS = 'cb.accessToken';
const REFRESH = 'cb.refreshToken';

/**
 * Jetons dans le coffre du système (Keychain sur iOS, Keystore sur Android) : jamais dans AsyncStorage ni en clair.
 * `WHEN_UNLOCKED_THIS_DEVICE_ONLY` : non sauvegardés dans le cloud ni transférés vers un autre appareil.
 */
export const secureTokenStorage: TokenStorage = {
  async load(): Promise<StoredTokens | null> {
    try {
      const [accessToken, refreshToken] = await Promise.all([SecureStore.getItemAsync(ACCESS), SecureStore.getItemAsync(REFRESH)]);
      return accessToken && refreshToken ? { accessToken, refreshToken } : null;
    } catch {
      return null; // coffre illisible : on repart d'une session vide plutôt que de planter
    }
  },
  async save(tokens) {
    const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
    await Promise.all([SecureStore.setItemAsync(ACCESS, tokens.accessToken, options), SecureStore.setItemAsync(REFRESH, tokens.refreshToken, options)]);
  },
  async clear() {
    await Promise.all([SecureStore.deleteItemAsync(ACCESS), SecureStore.deleteItemAsync(REFRESH)]).catch(() => undefined);
  },
};
