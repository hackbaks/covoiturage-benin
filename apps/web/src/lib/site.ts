export const SITE_NAME = 'Covoiturage Bénin';
export const DOWNLOAD_HREF = '/telecharger';

export interface NavItem {
  href: string;
  label: string;
}

/** Navigation principale (spécification W01 : Comment ça marche, Conducteurs, Sécurité, Aide). */
export const MAIN_NAV: readonly NavItem[] = [
  { href: '/comment-ca-marche', label: 'Comment ça marche' },
  { href: '/devenir-conducteur', label: 'Conducteurs' },
  { href: '/securite', label: 'Sécurité' },
  { href: '/aide', label: 'Aide' },
];

export const LEGAL_NAV: readonly NavItem[] = [
  { href: '/conditions', label: "Conditions d'utilisation" },
  { href: '/confidentialite', label: 'Confidentialité' },
  { href: '/charte', label: 'Charte du conducteur' },
];

/** Pages d'information de l'étape 8 (pied de page). */
export const INFO_NAV: readonly NavItem[] = [
  { href: '/ou-nous-roulons', label: 'Où nous roulons' },
  { href: '/mode-reservation', label: 'Mode de réservation' },
  { href: '/regles-annulation', label: 'Règles d’annulation' },
  { href: '/pieces-conducteurs', label: 'Pièces demandées aux conducteurs' },
];
