import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
// Design system unique : polices auto-hébergées (Geist pour les titres, JetBrains Mono pour le corps), variables, révélation au défilement.
import '@fontsource-variable/geist';
import '@fontsource-variable/jetbrains-mono';
import '@covoiturage/design-system/theme.css';
import '@covoiturage/design-system/web/reveal.css';
import './globals.css';
import { colors } from '@covoiturage/design-system/tokens';
import { Footer } from '@/components/Footer';
import { Header } from '@/components/Header';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';

export const metadata: Metadata = {
  title: { default: 'Covoiturage Bénin : partagez le trajet que vous faites déjà', template: '%s · Covoiturage Bénin' },
  description: 'Partage de trajets entre particuliers au Bénin. Pilote entre Porto-Novo et Cotonou : conducteurs et véhicules vérifiés, prix fixé par le conducteur, paiement par Mobile Money.',
  applicationName: 'Covoiturage Bénin',
  icons: { icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'Covoiturage', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: colors.accent,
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
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
