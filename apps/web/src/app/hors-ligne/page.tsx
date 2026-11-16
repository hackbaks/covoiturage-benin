import type { Metadata } from 'next';
import { WifiOff } from 'lucide-react';
import { SITE_NAME } from '@/lib/site';

export const metadata: Metadata = { title: 'Hors ligne', robots: { index: false } };

/** Affichée par le service worker quand le réseau est coupé. Statique : disponible sans connexion. */
export default function OfflinePage() {
  return (
    <>
      <header className="login-shell__brand">
        <p className="login-shell__name">{SITE_NAME}</p>
      </header>
      <main id="contenu" className="login-shell__main status-screen">
        <WifiOff size={40} strokeWidth={1.75} aria-hidden="true" className="status-screen__icon" />
        <h1 className="ui-h1">Tu n’es pas connecté</h1>
        <p className="ui-body ui-body--muted">Vérifie ta connexion mobile ou Wi-Fi, puis réessaie. Tes réservations confirmées restent valables.</p>
        <p className="ui-body ui-body--small">En cas de danger, appelle directement les secours : ces numéros fonctionnent sans internet.</p>
        <a href="" className="ui-button ui-button--primary">
          Réessayer
        </a>
      </main>
    </>
  );
}
