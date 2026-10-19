/**
 * Une requête qui change l'état (déconnexion) ne doit venir que de notre propre interface.
 * `Sec-Fetch-Site` est posé par le navigateur et ne peut pas être falsifié par une page tierce ; en son absence
 * (client non navigateur, très ancien navigateur) on se rabat sur `Origin` quand il est présent.
 */
export function isSameOriginRequest(headers: Pick<Headers, 'get'>, host: string | null): boolean {
  const site = headers.get('sec-fetch-site');
  if (site) return site === 'same-origin' || site === 'none';
  const origin = headers.get('origin');
  if (!origin) return true;
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}
