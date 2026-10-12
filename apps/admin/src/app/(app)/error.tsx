'use client';

/**
 * Affichée quand une page ne peut pas charger ses données (API indisponible, élément introuvable…).
 * Le message technique n'est pas montré : seulement ce qui aide à agir.
 */
export default function Error({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="card" role="alert">
      <h1>Impossible d’afficher cette page</h1>
      <p className="muted">
        {/introuvable/i.test(error.message) ? 'Cet élément n’existe pas ou n’est plus disponible.' : 'Le service ne répond pas comme prévu. Vos données ne sont pas perdues.'}
      </p>
      {error.digest && <p className="muted small">Référence : {error.digest}</p>}
      <button type="button" className="btn primary" onClick={() => reset()}>Réessayer</button>
    </section>
  );
}
