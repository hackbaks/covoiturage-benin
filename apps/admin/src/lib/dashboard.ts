import { summaryCount, type FinanceSummary } from './finance';
import { countLabel } from './format';
import { isOpenIncident, asItems, type Incident } from './incidents';

/** Plafond de page des files de l'API : au-delà, on affiche « 100+ » plutôt qu'un total faux. */
export const QUEUE_CAP = 100;

export interface Tile {
  key: string;
  title: string;
  value: string;
  href: string;
  alert?: boolean;
}

/** Données facultatives : une source absente (rôle sans accès, API indisponible) n'affiche simplement pas sa tuile. */
export interface DashboardExtras {
  identityPending?: number | null;
  vehiclesPending?: number | null;
  incidents?: unknown;
  finance?: FinanceSummary | null;
}

export function buildExtraTiles(x: DashboardExtras): Tile[] {
  const tiles: Tile[] = [];
  if (typeof x.identityPending === 'number') {
    tiles.push({ key: 'identity', title: 'Dossiers d’identité en attente', value: countLabel(x.identityPending, QUEUE_CAP), href: '/identity', alert: x.identityPending > 0 });
  }
  if (typeof x.vehiclesPending === 'number') {
    tiles.push({ key: 'vehicles', title: 'Véhicules à vérifier', value: countLabel(x.vehiclesPending, QUEUE_CAP), href: '/vehicles', alert: x.vehiclesPending > 0 });
  }
  if (x.incidents !== undefined && x.incidents !== null) {
    const open = asItems<Incident>(x.incidents).filter(isOpenIncident).length;
    const critical = asItems<Incident>(x.incidents).filter((i) => isOpenIncident(i) && i.severity === 'CRITICAL').length;
    tiles.push({ key: 'incidents', title: critical ? `Incidents ouverts (dont ${critical} critique${critical > 1 ? 's' : ''})` : 'Incidents ouverts', value: countLabel(open, QUEUE_CAP), href: '/incidents', alert: critical > 0 });
  }
  if (x.finance) {
    const failed = summaryCount(x.finance, 'FAILED');
    const disputed = summaryCount(x.finance, 'DISPUTED');
    tiles.push({ key: 'failed', title: 'Paiements en échec (30 jours)', value: String(failed), href: '/finance/payments', alert: failed > 0 });
    tiles.push({ key: 'disputes', title: 'Paiements en litige', value: String(disputed), href: '/finance/disputes', alert: disputed > 0 });
  }
  return tiles;
}
