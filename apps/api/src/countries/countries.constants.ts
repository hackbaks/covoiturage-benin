/**
 * Le Bénin est le pays par défaut : créé par la migration 0013, il est rattaché à tout utilisateur, trajet et
 * paiement qui n'indique pas de pays. Son identifiant est fixe pour que les valeurs par défaut de la base et du code concordent.
 */
export const DEFAULT_COUNTRY_ID = '00000000-0000-4000-8000-000000000229';
export const DEFAULT_CURRENCY = 'XOF';

/**
 * Devises acceptées. Les montants sont stockés en entiers (colonnes `…Xof`) : seules les devises sans
 * décimale peuvent donc être gérées sans conversion. Ajouter une devise à décimales exige de passer
 * les montants en unités mineures, ce qui est un autre chantier (voir docs/ECARTS_CAHIER_DES_CHARGES.md).
 */
export const ZERO_DECIMAL_CURRENCIES = ['XOF', 'XAF', 'GNF', 'RWF', 'KMF', 'DJF', 'BIF'] as const;

export function isSupportedCurrency(code: unknown): boolean {
  return typeof code === 'string' && (ZERO_DECIMAL_CURRENCIES as readonly string[]).includes(code);
}

/** Rayon (m) autour d'une ville dans lequel un point de départ ou d'arrivée est rattaché à un corridor. */
export const DEFAULT_CORRIDOR_RADIUS_KM = 15;
