import type { CountryItem } from '../api/stage8-passenger-a';

/** « Bénin · XOF » : nom et devise, rien d'autre n'est inventé. */
export const countryLine = (c: Pick<CountryItem, 'name' | 'currencyCode'>): string => `${c.name} · ${c.currencyCode}`;

/**
 * Le pays de l'utilisateur n'est pas renvoyé par `GET /me` et aucune route ne permet de le modifier :
 * la validation reste désactivée tant que l'API ne l'offre pas.
 */
export const COUNTRY_SELECTION_SUPPORTED = false;
