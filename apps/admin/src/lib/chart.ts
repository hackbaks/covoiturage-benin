/** Mise à l'échelle d'un diagramme en barres sobre (SVG, aucune bibliothèque). Fonctions pures, testées. */
export interface BarDatum {
  label: string;
  value: number;
}

export interface Bar extends BarDatum {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BarLayout {
  width: number;
  height: number;
  bars: Bar[];
  max: number;
}

/** Barres proportionnelles à la plus grande valeur ; une valeur négative ou illisible compte pour zéro. */
export function layoutBars(data: BarDatum[], width = 480, height = 160, gap = 12): BarLayout {
  const values = data.map((d) => (Number.isFinite(d.value) && d.value > 0 ? d.value : 0));
  const max = Math.max(0, ...values);
  const n = data.length;
  if (n === 0) return { width, height, bars: [], max: 0 };
  const barWidth = Math.max((width - gap * (n + 1)) / n, 1);
  const bars = data.map((d, i) => {
    const h = max === 0 ? 0 : Math.round((values[i] / max) * height * 100) / 100;
    return { ...d, value: values[i], x: gap + i * (barWidth + gap), y: height - h, width: barWidth, height: h };
  });
  return { width, height, bars, max };
}
