import type { ReactNode } from 'react';
import { CookieBanner } from './CookieBanner';
import { Footer } from './Footer';
import { Header } from './Header';

/** Habillage du site public (lien d'évitement, en-tête, pied de page). L'espace connecté (/app) a le sien. */
export function SiteChrome({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip-link" href="#contenu">
        Aller au contenu
      </a>
      <Header />
      <main id="contenu">{children}</main>
      <Footer />
      <CookieBanner />
    </>
  );
}
