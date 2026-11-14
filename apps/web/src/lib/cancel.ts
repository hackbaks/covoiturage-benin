/** « 3 h 20 » ou « 45 min » avant le départ (mêmes termes que le mobile). */
export function hoursLabel(h: number): string {
  if (h <= 0) return 'départ imminent ou dépassé';
  const total = Math.floor(h * 60);
  return total >= 60 ? `${Math.floor(total / 60)} h ${String(total % 60).padStart(2, '0')}` : `${total} min`;
}
