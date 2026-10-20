import { redirect } from 'next/navigation';
import { api, setFlash, type ApiResult } from './api';
import { CFG, type CorridorRow, type CountryRow } from './stage8-config-api';

export const loadCountries = () => api<CountryRow[]>(CFG.countries);

/** Pays demandé dans l'URL (`?pays=`), sinon le premier de la liste. */
export function pickCountry(countries: CountryRow[], wanted: string | undefined): CountryRow | undefined {
  return countries.find((c) => c.id === wanted) ?? countries[0];
}

/** Corridors de plusieurs pays ; une erreur sur l'un d'eux est renvoyée avec les lignes qui ont pu être lues. */
export async function loadCorridors(countries: CountryRow[]): Promise<{ rows: CorridorRow[]; error: string | null }> {
  const results = await Promise.all(countries.map((c) => api<CorridorRow[]>(CFG.corridors(c.id))));
  return {
    rows: results.flatMap((r) => r.data ?? []),
    error: results.find((r) => !r.ok)?.error ?? null,
  };
}

export const failTo = async (error: string, to: string): Promise<never> => {
  await setFlash({ type: 'err', text: error });
  redirect(to);
};

/** Termine une action : message puis redirection (vers `okTo` en cas de succès, `errTo` sinon). */
export async function done<T>(r: ApiResult<T>, okText: string, okTo: string, errTo: string = okTo): Promise<never> {
  await setFlash(r.ok ? { type: 'ok', text: okText } : { type: 'err', text: r.error ?? 'Erreur' });
  redirect(r.ok ? okTo : errTo);
}
