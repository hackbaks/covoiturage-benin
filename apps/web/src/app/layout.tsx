import type { Metadata } from 'next';
import type { ReactNode } from 'react';
// Design system unique : polices auto-hébergées (Geist pour les titres et les chiffres, Source Serif 4 pour le corps, JetBrains Mono conservée), variables, révélation au défilement.
import '@fontsource-variable/geist';
import '@fontsource-variable/source-serif-4';
import '@fontsource-variable/jetbrains-mono';
import '@covoiturage/design-system/theme.css';
import '@covoiturage/design-system/web/reveal.css';
import './globals.css';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';

export const metadata: Metadata = {
  title: { default: 'Covoiturage Bénin : partagez le trajet que vous faites déjà', template: '%s · Covoiturage Bénin' },
  description: 'Partage de trajets entre particuliers au Bénin. Pilote entre Porto-Novo et Cotonou : conducteurs et véhicules vérifiés, prix fixé par le conducteur, paiement par Mobile Money.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <a className="skip-link" href="#contenu">
          Aller au contenu
        </a>
        <Header />
        <main id="contenu">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
