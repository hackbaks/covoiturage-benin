import { demoServer, DEMO_ACCOUNTS } from '@/lib/demo-server';

/** Bandeau « démonstration » en haut de toutes les pages d'un serveur de démonstration. Rien ailleurs. */
export function DemoRibbon({ env }: { env?: Record<string, string | undefined> }) {
  if (!demoServer(env).on) return null;
  return (
    <div className="demo-ribbon" role="note">
      <strong>Démonstration</strong> : paiements, SMS et cartes simulés. Aucune donnée réelle, ne saisissez rien de personnel.
    </div>
  );
}

/** Comptes de test et code de connexion, sous le formulaire de connexion d'un serveur de démonstration. */
export function DemoLoginHint({ env }: { env?: Record<string, string | undefined> }) {
  const d = demoServer(env);
  if (!d.on || !d.code) return null;
  return (
    <aside className="demo-hint" aria-label="Comptes de démonstration">
      <p>
        <strong>Comptes de test</strong> : saisissez un numéro ci-dessous, puis le code <strong>{d.code}</strong>.
      </p>
      <ul>
        {DEMO_ACCOUNTS.map((a) => (
          <li key={a.phone}>
            {a.name} ({a.role}) : <code>{a.phone}</code>
          </li>
        ))}
      </ul>
      {d.anyNumber ? <p>Tout autre numéro peut aussi créer son propre compte de test avec ce code (aucun SMS n’est envoyé).</p> : null}
    </aside>
  );
}
