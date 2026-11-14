import Link from 'next/link';
import type { ReactNode } from 'react';
import { SITE_NAME } from '@/lib/site';
import { AppHeader } from './AppHeader';
import { AppNav } from './AppNav';

/** Coque de l'espace connecté : marque, navigation et zone de contenu. */
export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <header className="app-shell__brand">
        <Link href="/app" className="brand">
          {SITE_NAME}
        </Link>
      </header>
      <AppHeader />
      <AppNav />
      <main id="contenu" className="app-shell__main">
        {children}
      </main>
    </div>
  );
}
