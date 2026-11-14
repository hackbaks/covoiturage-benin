/** Onglets de l'espace connecté (mêmes que l'application mobile : Accueil, Réservations, Conduire, Profil). */
export interface AppTab {
  href: string;
  label: string;
  /** Adresses (et leurs sous-adresses) pour lesquelles l'onglet est actif. */
  match: readonly string[];
}

export const APP_TABS: readonly AppTab[] = [
  { href: '/app', label: 'Accueil', match: ['/app', '/app/recherche', '/app/resultats', '/app/trajet'] },
  { href: '/app/reservations', label: 'Réservations', match: ['/app/reservations', '/app/reservation', '/app/paiement', '/app/annulation', '/app/avis', '/app/messages'] },
  { href: '/app/conduire', label: 'Conduire', match: ['/app/conduire'] },
  { href: '/app/profil', label: 'Profil', match: ['/app/profil', '/app/notifications', '/app/identite', '/app/incidents', '/app/transactions'] },
];

/** Onglet actif pour une adresse : le plus spécifique l'emporte (/app/conduire/vehicules → Conduire, /app → Accueil). */
export function activeTab(pathname: string): AppTab | null {
  let best: { tab: AppTab; len: number } | null = null;
  for (const tab of APP_TABS) {
    for (const prefix of tab.match) {
      const hit = pathname === prefix || pathname.startsWith(`${prefix}/`);
      if (hit && (!best || prefix.length > best.len)) best = { tab, len: prefix.length };
    }
  }
  return best?.tab ?? null;
}

/** Adresses accessibles sans être connecté. */
export const APP_PUBLIC_PATHS: readonly string[] = ['/app/connexion'];
