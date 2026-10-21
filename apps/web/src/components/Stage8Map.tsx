import type { CorridorView } from '@/lib/stage8-format';

const W = 360;
const H = 260;
const PAD = 28;

/**
 * Carte claire désaturée : tracé schématique des corridors ouverts entre villes (projection plate, pas un fond de carte).
 * Uniquement des coordonnées renvoyées par l'API ; l'équivalent texte (liste) est toujours affiché à côté.
 */
export function CorridorMap({ corridors, label }: { corridors: CorridorView[]; label: string }) {
  const cities = new Map<string, { name: string; lat: number; lng: number }>();
  for (const c of corridors) {
    for (const p of [c.origin, c.destination]) if (p.lat !== undefined && p.lng !== undefined) cities.set(p.name, { name: p.name, lat: p.lat, lng: p.lng });
  }
  const pts = [...cities.values()];
  if (pts.length < 2) return null;
  const lats = pts.map((p) => p.lat);
  const lngs = pts.map((p) => p.lng);
  const [minLat, maxLat, minLng, maxLng] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const spanLat = maxLat - minLat || 1;
  const spanLng = maxLng - minLng || 1;
  const scale = Math.min((W - 2 * PAD) / spanLng, (H - 2 * PAD) / spanLat);
  const x = (lng: number) => PAD + (lng - minLng) * scale + (W - 2 * PAD - spanLng * scale) / 2;
  const y = (lat: number) => H - PAD - (lat - minLat) * scale - (H - 2 * PAD - spanLat * scale) / 2;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} style={{ width: '100%', maxWidth: '28rem', border: 'var(--border-width) solid var(--color-map-boundary)', background: 'var(--color-map-land)' }}>
      {corridors.map((c) =>
        c.origin.lat !== undefined && c.origin.lng !== undefined && c.destination.lat !== undefined && c.destination.lng !== undefined ? (
          <line key={c.id} x1={x(c.origin.lng)} y1={y(c.origin.lat)} x2={x(c.destination.lng)} y2={y(c.destination.lat)} stroke="var(--color-map-route)" strokeWidth={2} />
        ) : null,
      )}
      {pts.map((p) => (
        <g key={p.name}>
          <circle cx={x(p.lng)} cy={y(p.lat)} r={4} fill="var(--color-map-origin)" stroke="var(--color-map-route-outline)" strokeWidth={1.5} />
          <text x={x(p.lng) + 8} y={y(p.lat) + 4} fontSize={12} fill="var(--color-map-label)" stroke="var(--color-map-label-stroke)" strokeWidth={3} paintOrder="stroke" style={{ fontFamily: 'var(--font-family-body)' }}>
            {p.name}
          </text>
        </g>
      ))}
    </svg>
  );
}
