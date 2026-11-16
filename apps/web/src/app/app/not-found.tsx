import { SearchX } from 'lucide-react';
import Link from 'next/link';
import { SITE_NAME } from '@/lib/site';

/** Page introuvable de l'application : même habillage que la connexion, retour à l'accueil. */
export default function AppNotFound() {
  return (
    <div className="login-shell">
      <header className="login-shell__brand">
        <p className="login-shell__name">{SITE_NAME}</p>
      </header>
      <main id="contenu" className="login-shell__main status-screen">
        <SearchX size={40} strokeWidth={1.75} aria-hidden="true" className="status-screen__icon" />
        <h1 className="ui-h1">Page introuvable</h1>
        <p className="ui-body ui-body--muted">Le lien est peut-être ancien ou mal saisi.</p>
        <Link href="/app" className="ui-button ui-button--primary">
          Retour à l’accueil
        </Link>
      </main>
    </div>
  );
}
