import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { DemoRibbon } from '@/components/DemoRibbon';
// Design system unique : polices auto-hébergées (Inter), variables, puis habillage du back-office.
import '@fontsource-variable/inter';
import '@covoiturage/design-system/theme.css';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'Console · YENAWA', template: '%s · Console YENAWA' },
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body>
        <DemoRibbon />
        {children}
      </body>
    </html>
  );
}
