import { isAxiosError } from 'axios';
import type { ActiveCountry, FarePolicy, FareCapRejection, OpenCorridor } from '../api/stage8-trips';
import { formatXof } from '../lib/format';

/** Montant dans la devise du pays : `formatXof` pour le franc CFA, sinon « montant CODE ». */
export function formatMoney(value: number, currencyCode?: string | null): string {
  if (!currencyCode || currencyCode === 'XOF') return formatXof(value);
  return `${Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} ${currencyCode}`;
}

/** Libellé court de la devise (FCFA pour XOF). */
export function currencyLabel(currencyCode?: string | null): string {
  return !currencyCode || currencyCode === 'XOF' ? 'FCFA' : currencyCode;
}

/** Pays du trajet : celui d'un trajet existant, sinon l'unique pays ouvert (l'API rattache le trajet au pays du conducteur). */
export function pickCountry(countries: ActiveCountry[] | undefined, countryId?: string | null): ActiveCountry | null {
  if (!countries) return null;
  if (countryId) return countries.find((c) => c.id === countryId) ?? null;
  return countries.length === 1 ? countries[0] : null;
}

export function corridorLabel(c: Pick<OpenCorridor, 'origin' | 'destination'>): string {
  return `${c.origin.name} → ${c.destination.name}`;
}

/**
 * Le sélecteur de corridor n'apparaît que s'il y a des corridors ouverts. `required` (réglage `corridors.required`) n'est pas
 * exposé par l'API publique : tant qu'il est inconnu, le sélecteur reste facultatif (l'API détecte le corridor le plus proche).
 */
export function corridorSelector(corridors: OpenCorridor[] | undefined, required?: boolean): { visible: boolean; required: boolean } {
  const visible = (corridors?.length ?? 0) > 0 && required !== false;
  return { visible, required: required === true };
}

/** Plafond connu avant l'envoi : seulement quand le plafond est actif ET que le corridor choisi porte un montant. */
export function knownFareCap(policy: FarePolicy | undefined, corridor: OpenCorridor | undefined, rejectedCapXof?: number | null): number | null {
  if (typeof rejectedCapXof === 'number') return rejectedCapXof;
  if (!policy?.enabled || !corridor || corridor.maxFareXof === null) return null;
  return corridor.maxFareXof;
}

export function fareCapRejection(error: unknown): FareCapRejection | null {
  if (!isAxiosError(error) || error.response?.status !== 422) return null;
  const d = error.response.data as { code?: unknown; message?: unknown; capXof?: unknown } | undefined;
  if (!d || d.code !== 'FARE_ABOVE_CAP') return null;
  const message = Array.isArray(d.message) ? d.message.filter((m) => typeof m === 'string').join(' ') : typeof d.message === 'string' ? d.message : '';
  return { message: message || 'Ce prix dépasse le maximum autorisé.', capXof: typeof d.capXof === 'number' ? d.capXof : null };
}
