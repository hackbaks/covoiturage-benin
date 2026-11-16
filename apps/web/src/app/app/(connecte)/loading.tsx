/** Affiché pendant le chargement d'un écran : l'en-tête et la barre restent en place, le contenu se prépare. */
export default function Loading() {
  return (
    <div className="ui-skeleton" role="status" aria-live="polite">
      <span className="sr-only">Chargement…</span>
      <div className="ui-skeleton__line ui-skeleton__line--title" />
      <div className="ui-skeleton__line" />
      <div className="ui-skeleton__block" />
    </div>
  );
}
