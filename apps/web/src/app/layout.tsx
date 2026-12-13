import { DemoRibbon } from '@/components/DemoRibbon';
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
// Design system unique : polices auto-hébergées (Geist pour les titres, JetBrains Mono pour le corps), variables, révélation au défilement.
import '@fontsource-variable/inter';
import '@covoiturage/design-system/theme.css';
import '@covoiturage/design-system/web/reveal.css';
import './globals.css';
import { colors } from '@covoiturage/design-system/tokens';
import { ServiceWorkerRegister } from '@/components/ServiceWorkerRegister';

export const metadata: Metadata = {
  title: { default: 'YENAWA : covoiturage au Bénin, partagez le trajet que vous faites déjà', template: '%s · YENAWA' },
  description: 'Partage de trajets entre particuliers au Bénin. Pilote entre Porto-Novo et Cotonou : conducteurs et véhicules vérifiés, prix fixé par le conducteur, paiement par Mobile Money.',
  applicationName: 'YENAWA',
  icons: { icon: [{ url: '/icons/icon.svg', type: 'image/svg+xml' }, { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: '/icons/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'YENAWA', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: colors.accent,
};

// Le jeton (nonce) de la CSP change à chaque requête : toutes les pages sont donc rendues à la demande, jamais préfabriquées.
export const dynamic = 'force-dynamic';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <DemoRibbon />
        {children}
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}
