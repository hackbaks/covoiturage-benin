/*
 * Copie de apps/mobile/src/lib/input.ts (le mobile est un projet npm autonome : il ne peut pas le partager).
 * Seuls les chemins d'import diffèrent ; le test mobile-parity échoue si les deux fichiers divergent : modifier les deux.
 */
/** Saisies de formulaires : analyse et validation, sans dépendre de l'interface (testées à part). */

/** « 31/12/2027 » → ISO (fin de journée, heure du Bénin), ou null si la date n'existe pas. */
export function parseFrDate(input: string): string | null {
  const m = /^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/.exec(input.trim());
  if (!m) return null;
  const [d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(y, mo - 1, d));
  // Refuse « 31/02/2027 » : Date.UTC la reporterait au 3 mars sans erreur.
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
  return new Date(Date.UTC(y, mo - 1, d, 22, 59)).toISOString(); // 23:59 au Bénin (UTC+1)
}

/** Plaque : lettres, chiffres, espaces et tirets, 3 à 15 caractères (même règle que l'API). */
export function isValidPlate(plate: string): boolean {
  return /^[A-Za-z0-9 -]{3,15}$/.test(plate.trim());
}

/** Montant en FCFA saisi à la main (« 1 500 », « 1500 ») → entier, ou null. */
export function parseXof(input: string): number | null {
  const clean = input.replace(/[\s .]/g, '');
  return /^\d{1,7}$/.test(clean) ? Number(clean) : null;
}

export interface VehicleDraft {
  plate: string;
  brand: string;
  model: string;
  color: string;
  seats: number;
}

export function vehicleError(v: VehicleDraft): string | null {
  if (!isValidPlate(v.plate)) return 'Plaque invalide (lettres, chiffres, espaces et tirets).';
  if (!v.brand.trim() || !v.model.trim() || !v.color.trim()) return 'Marque, modèle et couleur sont obligatoires.';
  if (!Number.isInteger(v.seats) || v.seats < 1 || v.seats > 9) return 'Indique le nombre de places passagers (1 à 9).';
  return null;
}
