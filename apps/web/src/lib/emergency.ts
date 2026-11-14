/*
 * Copie de apps/mobile/src/lib/emergency.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
/**
 * Numéros affichés quand le serveur est injoignable. VALEURS PAR DÉFAUT À VÉRIFIER auprès des autorités avant la
 * mise en production : l'administration les définit côté serveur (Paramètres), l'application utilise ceux du serveur
 * dès qu'elle les reçoit. L'application n'appelle jamais les secours d'elle-même.
 */
export const FALLBACK_EMERGENCY_NUMBERS = [
  { label: 'Police / Gendarmerie', number: '117' },
  { label: 'Sapeurs-pompiers', number: '118' },
  { label: 'Urgence médicale', number: '112' },
];

export const SOS_OFFLINE_MESSAGE =
  "Impossible de joindre notre équipe pour l'instant (pas de réseau). Appelle directement les secours avec les numéros ci-dessous.";

/** `tel:` n'accepte que chiffres, + et espaces : on nettoie pour ne jamais composer autre chose qu'un numéro. */
export function telUrl(number: string): string | null {
  const clean = number.replace(/[\s.\-()]/g, '');
  return /^\+?\d{2,15}$/.test(clean) ? `tel:${clean}` : null;
}
