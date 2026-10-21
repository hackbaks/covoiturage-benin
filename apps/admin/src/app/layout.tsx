import type { Metadata } from 'next';
import type { ReactNode } from 'react';
// Design system unique : polices auto-hébergées (Geist pour les titres et les chiffres, Source Serif 4 pour le corps, JetBrains Mono conservée), variables, puis habillage du back-office.
import '@fontsource-variable/geist';
import '@fontsource-variable/source-serif-4';
import '@fontsource-variable/jetbrains-mono';
import '@covoiturage/design-system/theme.css';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Back-office · Covoiturage Bénin', template: '%s · Back-office Covoiturage' },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
