import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Accueil', robots: { index: false } };

/** Accueil de l'espace connecté (la recherche arrive à l'étape suivante). */
export default function AppHomePage() {
  return (
    <section className="app-page" aria-labelledby="titre-page">
      <h1 id="titre-page">Tu vas quelque part ?</h1>
      <p className="muted">Trouve un trajet entre Porto-Novo, Cotonou et au-delà.</p>
    </section>
  );
}
