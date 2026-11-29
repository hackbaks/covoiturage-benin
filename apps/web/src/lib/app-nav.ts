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

/** Vrai pour les quatre écrans racines des onglets : seuls écrans où la barre du bas s'affiche sur téléphone (comme le mobile). */
export function isTabRoot(pathname: string): boolean {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return APP_TABS.some((t) => t.href === p);
}

/** Écrans plein cadre sans navigation (première prise de contact). */
export function isBareScreen(pathname: string): boolean {
  return pathname === '/app/bienvenue' || pathname.startsWith('/app/bienvenue/');
}

/** Titre de chaque écran (l'en-tête de téléphone l'affiche ; aligné sur les titres de l'application mobile). */
const TITLES: ReadonlyArray<readonly [RegExp, string]> = [
  [/^\/app\/bienvenue/, 'Bienvenue'],
  [/^\/app\/recherche$/, 'Rechercher'],
  [/^\/app\/resultats$/, 'Résultats'],
  [/^\/app\/trajet\/[^/]+$/, 'Trajet'],
  [/^\/app\/reservation\/[^/]+$/, 'Réservation'],
  [/^\/app\/paiement\/[^/]+$/, 'Paiement'],
  [/^\/app\/annulation\/[^/]+$/, 'Annulation'],
  [/^\/app\/avis\/[^/]+$/, 'Avis'],
  [/^\/app\/messages\/[^/]+$/, 'Messages'],
  [/^\/app\/recu\/[^/]+$/, 'Reçu'],
  [/^\/app\/remplacement\/[^/]+$/, 'Remplacement'],
  [/^\/app\/conduire\/candidature$/, 'Devenir conducteur'],
  [/^\/app\/conduire\/trajet\/[^/]+\/annuler$/, 'Annuler le trajet'],
  [/^\/app\/conduire\/trajet\/[^/]+\/modifier$/, 'Modifier le trajet'],
  [/^\/app\/conduire\/trajet\/[^/]+$/, 'Trajet'],
  [/^\/app\/conduire\/trajets\/nouveau$/, 'Publier un trajet'],
  [/^\/app\/conduire\/trajets$/, 'Mes trajets'],
  [/^\/app\/conduire\/vehicules\/nouveau$/, 'Ajouter un véhicule'],
  [/^\/app\/conduire\/vehicules$/, 'Mes véhicules'],
  [/^\/app\/conduire\/vehicule\/[^/]+$/, 'Véhicule'],
  [/^\/app\/evaluations\/[^/]+$/, 'Évaluations'],
  [/^\/app\/identite$/, 'Identité'],
  [/^\/app\/incidents\/nouveau$/, 'Signaler un incident'],
  [/^\/app\/incidents\/[^/]+$/, 'Incident'],
  [/^\/app\/incidents$/, 'Incidents'],
  [/^\/app\/legal\/[^/]+$/, 'Informations légales'],
  [/^\/app\/notifications\/preferences$/, 'Préférences'],
  [/^\/app\/notifications$/, 'Notifications'],
  [/^\/app\/profil\/modifier$/, 'Modifier le profil'],
  [/^\/app\/reversements$/, 'Versements'],
  [/^\/app\/signaler$/, 'Signaler'],
  [/^\/app\/transactions$/, 'Transactions'],
  [/^\/app\/urgence$/, 'Urgence'],
  [/^\/app\/bloques$/, 'Personnes bloquées'],
];

/** Écran parent (cible du bouton Retour quand l'historique du navigateur ne peut pas servir). */
const PARENTS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^\/app\/conduire\/trajet\/([^/]+)\/(annuler|modifier)$/, '/app/conduire/trajet/$1'],
  [/^\/app\/conduire\/trajet\/[^/]+$/, '/app/conduire/trajets'],
  [/^\/app\/conduire\/trajets\/nouveau$/, '/app/conduire/trajets'],
  [/^\/app\/conduire\/vehicules\/nouveau$/, '/app/conduire/vehicules'],
  [/^\/app\/conduire\/vehicule\/[^/]+$/, '/app/conduire/vehicules'],
  [/^\/app\/conduire\/(trajets|vehicules|candidature)$/, '/app/conduire'],
  [/^\/app\/incidents\/(nouveau|[^/]+)$/, '/app/incidents'],
  [/^\/app\/incidents$/, '/app/profil'],
  [/^\/app\/notifications\/preferences$/, '/app/notifications'],
  [/^\/app\/profil\/modifier$/, '/app/profil'],
  [/^\/app\/(paiement|annulation|avis|messages|remplacement)\/([^/]+)$/, '/app/reservation/$2'],
  [/^\/app\/reservation\/[^/]+$/, '/app/reservations'],
  [/^\/app\/recu\/[^/]+$/, '/app/transactions'],
  [/^\/app\/resultats$/, '/app/recherche'],
  [/^\/app\/recherche$/, '/app'],
  [/^\/app\/trajet\/[^/]+$/, '/app/resultats'],
];

export function screenTitle(pathname: string): string {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  return TITLES.find(([re]) => re.test(p))?.[1] ?? activeTab(p)?.label ?? 'YENAWA';
}

export function parentOf(pathname: string): string {
  const p = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  for (const [re, to] of PARENTS) if (re.test(p)) return p.replace(re, to);
  return activeTab(p)?.href ?? '/app';
}
