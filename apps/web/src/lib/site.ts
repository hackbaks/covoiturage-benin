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
