import { layoutBars, type BarDatum } from '@/lib/chart';

/**
 * Diagramme en barres sobre : SVG sans bibliothèque, couleurs par variables CSS (classes), valeurs écrites sous
 * forme de tableau accessible. La couleur ne porte jamais seule le sens : chaque barre a son libellé et sa valeur.
 */
export function BarChart({ title, data, format = (n) => String(n) }: { title: string; data: BarDatum[]; format?: (n: number) => string }) {
  const layout = layoutBars(data);
  if (data.length === 0) return <p className="muted">Aucune donnée sur la période.</p>;
  const labelSpace = 40;
  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${layout.width} ${layout.height + labelSpace}`} role="img" aria-label={title} preserveAspectRatio="xMidYMid meet">
        <line className="chart-axis" x1={0} x2={layout.width} y1={layout.height} y2={layout.height} />
        {layout.bars.map((b) => (
          <g key={b.label}>
            <rect className="chart-bar" x={b.x} y={b.y} width={b.width} height={b.height}>
              <title>{`${b.label} : ${format(b.value)}`}</title>
            </rect>
            <text className="chart-label" x={b.x + b.width / 2} y={layout.height + 16} textAnchor="middle">{b.label}</text>
            <text className="chart-value" x={b.x + b.width / 2} y={layout.height + 32} textAnchor="middle">{format(b.value)}</text>
          </g>
        ))}
      </svg>
    </figure>
  );
}
