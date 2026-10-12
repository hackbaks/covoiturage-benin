import { create } from 'zustand';
import { apiClient, getMe, httpStatus, logoutRequest, setSessionExpiredListener, verifyOtp } from '../api';
import type { Me } from '../api/types';

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn' | 'error';

interface AuthState {
  status: AuthStatus;
  user: Me | null;
  /** Message affiché quand le démarrage échoue pour une raison réseau (la session est conservée). */
  error: string | null;
  bootstrap: () => Promise<void>;
  signIn: (phone: string, code: string) => Promise<Me>;
  signOut: () => Promise<void>;
  setUser: (user: Me) => void;
}

/**
 * Profil à compléter avant d'utiliser l'application : prénom, consentement et acceptation des textes à jour.
 * Le serveur reste juge : il refuse de toute façon les actions sensibles sans acceptation.
 */
export function needsOnboarding(user: Me | null): boolean {
  return !!user && (!user.firstName || !user.consentAt || user.legal?.memberUpToDate === false);
}

export const useAuth = create<AuthState>((set, get) => ({
  status: 'loading',
  user: null,
  error: null,

  /** Au lancement : session existante ? Une panne réseau ne doit JAMAIS déconnecter l'utilisateur. */
  async bootstrap() {
    set({ status: 'loading', error: null });
    const client = apiClient();
    if (!(await client.accessToken())) {
      set({ status: 'signedOut', user: null });
      return;
    }
    try {
      set({ status: 'signedIn', user: await getMe() });
    } catch (e) {
      const status = httpStatus(e);
      if (status === 401 || status === 403 || (e as Error).name === 'SessionExpiredError') {
        await client.setTokens(null);
        set({ status: 'signedOut', user: null });
      } else {
        set({ status: 'error', error: 'Impossible de joindre le serveur. Vérifiez votre connexion.' });
      }
    }
  },

  async signIn(phone, code) {
    const tokens = await verifyOtp(phone, code, 'mobile');
    await apiClient().setTokens({ accessToken: tokens.accessToken, refreshToken: tokens.refreshToken });
    const user = await getMe();
    set({ status: 'signedIn', user, error: null });
    return user;
  },

  async signOut() {
    const client = apiClient();
    const refreshToken = await client.refreshToken();
    // Révocation côté serveur au mieux : l'utilisateur est déconnecté localement dans tous les cas.
    if (refreshToken) await logoutRequest(refreshToken).catch(() => undefined);
    await client.setTokens(null);
    set({ status: 'signedOut', user: null, error: null });
  },

  setUser: (user) => set({ user }),
}));

// Session expirée (jeton de rafraîchissement refusé) : retour à la connexion sans toucher au réseau.
setSessionExpiredListener(() => {
  if (useAuth.getState().status !== 'signedOut') useAuth.setState({ status: 'signedOut', user: null });
});
