import {
  type CorridorView,
  type CountryView,
  type CancellationPolicyView,
  type DocumentRequirementsView,
  parseCancellationPolicy,
  parseDocumentRequirements,
} from './stage8-format';

/** Adresse de l'API (serveur uniquement). */
export const API_URL = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/api/v1';

export type ApiResult<T> = { ok: true; data: T } | { ok: false; message: string };

type Fetcher = typeof fetch;

/** Lecture publique en GET. Toute erreur (réseau, statut, JSON) devient un résultat `ok: false` : la page affiche un état d'erreur. */
export async function getPublic<T>(path: string, parse: (raw: unknown) => T | null, fetcher: Fetcher = fetch): Promise<ApiResult<T>> {
  try {
    const res = await fetcher(`${API_URL}${path}`, { headers: { accept: 'application/json' }, cache: 'no-store', signal: AbortSignal.timeout(5000) });
    if (!res.ok) return { ok: false, message: 'Le service ne répond pas pour le moment.' };
    const data = parse(await res.json());
    return data === null ? { ok: false, message: 'La réponse du service est inattendue.' } : { ok: true, data };
  } catch {
    return { ok: false, message: 'Le service est injoignable pour le moment.' };
  }
}

function parseCountries(raw: unknown): CountryView[] | null {
  if (!Array.isArray(raw)) return null;
  const out: CountryView[] = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object') return null;
    const { id, isoCode, name, currencyCode, timezone } = c as Record<string, unknown>;
    if (typeof id !== 'string' || typeof name !== 'string' || typeof currencyCode !== 'string') return null;
    out.push({ id, isoCode: typeof isoCode === 'string' ? isoCode : '', name, currencyCode, timezone: typeof timezone === 'string' ? timezone : undefined });
  }
  return out;
}

function parseCorridors(raw: unknown): CorridorView[] | null {
  if (!Array.isArray(raw)) return null;
  const out: CorridorView[] = [];
  for (const c of raw) {
    if (!c || typeof c !== 'object') return null;
    const { id, origin, destination } = c as Record<string, { name?: unknown; lat?: unknown; lng?: unknown } | undefined | string>;
    if (typeof id !== 'string' || !origin || typeof origin === 'string' || !destination || typeof destination === 'string') return null;
    if (typeof origin.name !== 'string' || typeof destination.name !== 'string') return null;
    const num = (v: unknown) => (typeof v === 'number' ? v : undefined);
    out.push({ id, origin: { name: origin.name, lat: num(origin.lat), lng: num(origin.lng) }, destination: { name: destination.name, lat: num(destination.lat), lng: num(destination.lng) } });
  }
  return out;
}

export const fetchCountries = (f?: Fetcher) => getPublic('/countries', parseCountries, f);
export const fetchCorridors = (countryId: string, f?: Fetcher) => getPublic(`/countries/${encodeURIComponent(countryId)}/corridors`, parseCorridors, f);
export const fetchCancellationPolicy = (f?: Fetcher): Promise<ApiResult<CancellationPolicyView>> => getPublic('/cancellation-policy', parseCancellationPolicy, f);
export const fetchDocumentRequirements = (countryId: string, f?: Fetcher) =>
  getPublic(`/countries/${encodeURIComponent(countryId)}/document-requirements`, parseDocumentRequirements, f);

export interface CountryCorridors {
  country: CountryView;
  corridors: ApiResult<CorridorView[]>;
}
export interface CountryDocuments {
  country: CountryView;
  requirements: ApiResult<DocumentRequirementsView>;
}

/** Pays ouverts puis, pour chacun, une charge utile (en parallèle). Un échec par pays n'empêche pas l'affichage des autres. */
async function perCountry<T>(load: (c: CountryView) => Promise<T>, f?: Fetcher): Promise<ApiResult<Array<{ country: CountryView; value: T }>>> {
  const countries = await fetchCountries(f);
  if (!countries.ok) return countries;
  const rows = await Promise.all(countries.data.map(async (country) => ({ country, value: await load(country) })));
  return { ok: true, data: rows };
}

export async function loadCorridorsByCountry(f?: Fetcher): Promise<ApiResult<CountryCorridors[]>> {
  const r = await perCountry((c) => fetchCorridors(c.id, f), f);
  return r.ok ? { ok: true, data: r.data.map((x) => ({ country: x.country, corridors: x.value })) } : r;
}

export async function loadDocumentsByCountry(f?: Fetcher): Promise<ApiResult<CountryDocuments[]>> {
  const r = await perCountry((c) => fetchDocumentRequirements(c.id, f), f);
  return r.ok ? { ok: true, data: r.data.map((x) => ({ country: x.country, requirements: x.value })) } : r;
}
