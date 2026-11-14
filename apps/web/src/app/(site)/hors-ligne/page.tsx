import type { Metadata } from 'next';
import { PageHero } from '@/components/layout';

export const metadata: Metadata = { title: 'Hors ligne', robots: { index: false } };

/** Affichée par le service worker quand le réseau est coupé. Statique : disponible sans connexion. */
export default function OfflinePage() {
  return (
    <PageHero eyebrow="Hors ligne" title="Vous n’êtes pas connecté." lead="Vérifiez votre connexion mobile ou Wi-Fi, puis réessayez. Vos réservations confirmées restent valables.">
      <p>En cas de danger, appelez directement les secours : ces numéros fonctionnent sans internet.</p>
      <div className="btn-row">
        <a href="" className="btn btn--primary">
          Réessayer
        </a>
      </div>
    </PageHero>
  );
}
