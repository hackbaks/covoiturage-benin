/**
 * Meilleure position disponible en quelques secondes ; jamais bloquant : une alerte sans position vaut mieux que pas d'alerte.
 * Refus, indisponibilité ou délai dépassé donnent `null` (aucune coordonnée n'est inventée).
 */
export function bestPosition(geo: Pick<Geolocation, 'getCurrentPosition'> | undefined, timeoutMs = 8000): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    if (!geo) return resolve(null);
    const timer = setTimeout(() => resolve(null), timeoutMs);
    try {
      geo.getCurrentPosition(
        (p) => {
          clearTimeout(timer);
          resolve({ lat: p.coords.latitude, lng: p.coords.longitude });
        },
        () => {
          clearTimeout(timer);
          resolve(null);
        },
        { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 120_000 },
      );
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}
