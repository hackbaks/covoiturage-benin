import { isAxiosError } from 'axios';
import type { ActiveCountry, FarePolicy, FareCapRejection, OpenCorridor } from '../api/stage8-trips';
import type { BookingMode } from '../lib/booking-mode';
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

/** Pays du trajet : celui d'un trajet existant, sinon le pays du profil (`GET /me`). Aucun repli sur « l'unique pays ouvert ». */
export function pickCountry(countries: ActiveCountry[] | undefined, countryId?: string | null): ActiveCountry | null {
  if (!countries || !countryId) return null;
  return countries.find((c) => c.id === countryId) ?? null;
}

export function corridorLabel(c: Pick<OpenCorridor, 'origin' | 'destination'>): string {
  return `${c.origin.name} → ${c.destination.name}`;
}

/**
 * Le sélecteur de corridor apparaît dès qu'un corridor est ouvert. Il est obligatoire quand le pays l'exige
 * (`corridorsRequired` de `GET /countries/:id/fare-policy`), facultatif sinon (l'API détecte le corridor le plus proche).
 */
export function corridorSelector(corridors: OpenCorridor[] | undefined, required?: boolean): { visible: boolean; required: boolean } {
  const visible = (corridors?.length ?? 0) > 0;
  return { visible, required: visible && required === true };
}

/** Mode de réservation par défaut : l'option « acceptation automatique » du profil (vrai = confirmation immédiate). */
export function defaultBookingMode(autoAccept: boolean | undefined): BookingMode {
  return autoAccept === false ? 'MANUAL' : 'AUTOMATIC';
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
