import { formatXof } from '../lib/format';

/** Montant dans la devise du pays du trajet quand l'API la fournit ; FCFA (XOF/XAF) ou devise inconnue : `formatXof`. */
export function formatMoney(value: number | null | undefined, currencyCode?: string | null): string {
  if (value === null || value === undefined) return '—';
  if (!currencyCode || currencyCode === 'XOF') return formatXof(value);
  const grouped = Math.round(value).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${grouped} ${currencyCode === 'XAF' ? 'FCFA' : currencyCode}`;
}
