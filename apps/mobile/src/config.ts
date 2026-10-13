/**
 * Configuration. `EXPO_PUBLIC_*` est intégré à l'application au moment du build : jamais de secret ici.
 * Émulateur Android : utiliser http://10.0.2.2:3000/api/v1 (l'émulateur ne voit pas « localhost » de la machine).
 */
const DEFAULT_URL = 'http://localhost:3000/api/v1';

export function resolveApiUrl(raw: string | undefined, dev: boolean): string {
  const url = (raw ?? DEFAULT_URL).replace(/\/+$/, '');
  // En production, jamais de HTTP clair : le jeton de connexion et les données personnelles transiteraient en clair.
  if (!dev && !url.startsWith('https://')) {
    throw new Error("EXPO_PUBLIC_API_URL doit être une adresse https:// dans une version de production.");
  }
  return url;
}

export const API_URL = resolveApiUrl(process.env.EXPO_PUBLIC_API_URL, __DEV__);

/** Adresse publique du serveur (liens de partage affichés à l'utilisateur). */
export const SUPPORT_NUMBER_HINT = 'Les numéros d’urgence sont fournis par l’application.';

/** Bannière « démonstration » : activée par EXPO_PUBLIC_DEMO_MODE=1 (par défaut en développement seulement). */
export const DEMO_MODE = process.env.EXPO_PUBLIC_DEMO_MODE ? process.env.EXPO_PUBLIC_DEMO_MODE === '1' : __DEV__;
