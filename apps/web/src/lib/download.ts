/** Fichier JSON lisible (indenté, UTF-8) : contenu et nom prêts pour un téléchargement. */
export function jsonFile(name: string, data: unknown): { name: string; text: string; type: string } {
  return { name, text: JSON.stringify(data, null, 2), type: 'application/json;charset=utf-8' };
}

/** Déclenche le téléchargement dans le navigateur (aucune donnée n'est envoyée ailleurs : le fichier est fabriqué sur place). */
export function downloadJson(name: string, data: unknown): void {
  const f = jsonFile(name, data);
  const url = URL.createObjectURL(new Blob([f.text], { type: f.type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = f.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
