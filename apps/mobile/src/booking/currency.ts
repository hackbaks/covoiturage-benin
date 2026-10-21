import type { ReservationDetailB } from '../api/stage8-passenger-b';

/** Devise d'une réservation : racine, sinon résumé du trajet ; `undefined` si l'API ne la donne pas (repli sur le trajet ou le devis). */
export const reservationCurrency = (b: Pick<ReservationDetailB, 'currencyCode' | 'trip'> | null | undefined): string | undefined =>
  b?.currencyCode || b?.trip?.currencyCode || undefined;

/** « Règles appliquées : commission v{N} » ; null si la version n'est pas fournie (0 = valeur par défaut du code, affichée). */
export const commissionRulesLine = (version: number | string | null | undefined): string | null =>
  version === null || version === undefined || version === '' ? null : `Règles appliquées : commission v${version}`;
