import { demoServer } from '@/lib/demo-server';

/** Bandeau « démonstration » en haut de la console d'un serveur de démonstration. Rien ailleurs. */
export function DemoRibbon({ env }: { env?: Record<string, string | undefined> }) {
  if (!demoServer(env).on) return null;
  return (
    <div className="demo-ribbon" role="note">
      <strong>Démonstration</strong> : paiements, SMS et cartes simulés. Aucune donnée réelle.
    </div>
  );
}

/** Compte administrateur de test et code de connexion, sous le formulaire de connexion. */
export function DemoLoginHint({ env }: { env?: Record<string, string | undefined> }) {
  const d = demoServer(env);
  if (!d.on || !d.code) return null;
  return (
    <aside className="demo-hint" aria-label="Compte de démonstration">
      <p>
        <strong>Compte de test</strong> : numéro <code>+22901000003</code>, code <strong>{d.code}</strong>.
      </p>
    </aside>
  );
}
