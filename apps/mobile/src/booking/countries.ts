import type { CountryItem } from '../api/stage8-passenger-a';

/** « Bénin · XOF » : nom et devise, rien d'autre n'est inventé. */
export const countryLine = (c: Pick<CountryItem, 'name' | 'currencyCode'>): string => `${c.name} · ${c.currencyCode}`;
