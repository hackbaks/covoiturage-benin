export type AdminRole = 'SUPER_ADMIN' | 'SUPPORT' | 'VERIFICATION' | 'MODERATION' | 'FINANCE';

export const ROLE_LABELS: Record<AdminRole, string> = {
  SUPER_ADMIN: 'Super-administrateur',
  SUPPORT: 'Support',
  VERIFICATION: 'Vérification',
  MODERATION: 'Modération',
  FINANCE: 'Finance',
};

export interface NavItem {
  href: string;
  label: string;
  /** Rôles autorisés ; SUPER_ADMIN a toujours accès. Absent = tout administrateur. */
  roles?: AdminRole[];
}

/**
 * Menu du back-office. Doit rester cohérent avec les décorateurs `@AdminRoles` de l'API :
 * l'interface masque ce qui est interdit, mais c'est l'API qui fait foi (un lien masqué n'est pas une protection).
 */
export const NAV: NavItem[] = [
  { href: '/', label: 'Tableau de bord' },
  { href: '/drivers', label: 'Dossiers conducteurs', roles: ['VERIFICATION', 'MODERATION'] },
  { href: '/users', label: 'Utilisateurs', roles: ['SUPPORT', 'MODERATION', 'VERIFICATION'] },
  { href: '/identity', label: 'Vérification d’identité', roles: ['VERIFICATION'] },
  { href: '/vehicles', label: 'Véhicules à vérifier', roles: ['VERIFICATION'] },
  { href: '/documents/pending', label: 'Pièces à examiner', roles: ['VERIFICATION', 'SUPPORT'] },
  { href: '/vehicles/blocked', label: 'Véhicules bloqués', roles: ['VERIFICATION', 'SUPPORT'] },
  { href: '/trips/suspension-cancelled', label: 'Trajets annulés', roles: ['MODERATION', 'SUPPORT', 'FINANCE'] },
  { href: '/trips', label: 'Trajets', roles: ['SUPPORT', 'MODERATION', 'FINANCE'] },
  { href: '/finance', label: 'Finance', roles: ['FINANCE'] },
  { href: '/incidents', label: 'Incidents', roles: ['SUPPORT', 'MODERATION', 'FINANCE'] },
  { href: '/replacements', label: 'Remplacements', roles: ['SUPPORT', 'FINANCE'] },
  { href: '/reports', label: 'Signalements', roles: ['MODERATION', 'SUPPORT'] },
  { href: '/emergencies', label: 'Urgences', roles: ['SUPPORT', 'MODERATION'] },
  { href: '/abuse', label: 'Comportements', roles: ['MODERATION'] },
  { href: '/reviews', label: 'Avis à modérer', roles: ['MODERATION'] },
  { href: '/meeting-points', label: 'Points de rendez-vous', roles: ['MODERATION'] },
  { href: '/notifications', label: 'Notifications', roles: ['SUPPORT'] },
  { href: '/security', label: 'Sécurité des transactions', roles: ['FINANCE', 'SUPPORT'] },
  { href: '/exports', label: 'Exports', roles: ['SUPPORT', 'FINANCE'] },
  { href: '/settings', label: 'Paramètres', roles: [] },
  // Étape 8 : configuration multi-pays (super-administrateur seulement).
  { href: '/pays', label: 'Pays', roles: [] },
  { href: '/corridors', label: 'Corridors', roles: [] },
  { href: '/reglages-pays', label: 'Réglages par pays', roles: [] },
  { href: '/pieces-exigees', label: 'Pièces exigées', roles: [] },
  { href: '/roles', label: 'Administrateurs', roles: [] },
  { href: '/audit', label: "Journal d'audit", roles: [] },
];

export function canAccess(role: AdminRole, item: Pick<NavItem, 'roles'>): boolean {
  if (role === 'SUPER_ADMIN') return true;
  if (!item.roles) return true; // tout administrateur
  return item.roles.includes(role); // liste vide = super-administrateur seulement
}

export function navFor(role: AdminRole): NavItem[] {
  return NAV.filter((item) => canAccess(role, item));
}

/** Retrouve l'entrée de menu qui gouverne un chemin (pour contrôler l'accès côté interface). */
export function itemForPath(pathname: string): NavItem | undefined {
  return [...NAV].sort((a, b) => b.href.length - a.href.length).find((i) => (i.href === '/' ? pathname === '/' : pathname === i.href || pathname.startsWith(`${i.href}/`)));
}
