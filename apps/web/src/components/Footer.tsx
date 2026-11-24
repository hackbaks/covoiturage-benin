import Link from 'next/link';
import { ManageCookiesButton } from './CookieBanner';
import { textsValidated } from '@/lib/legal-source';
import { LEGAL_NAV, MAIN_NAV, SITE_NAME } from '@/lib/site';

/** Pied de page sombre (surface-inverse) : liens légaux, contact, mention « Version pilote ». */
export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container grid-12 site-footer__grid">
        <div className="col-4">
          <p className="site-footer__brand">{SITE_NAME}</p>
          <p className="small">Partage de trajets entre particuliers. Version pilote : Porto-Novo et Cotonou.</p>
        </div>
        <nav className="col-3" aria-label="Pied de page : le site">
          <h2 className="site-footer__title">Le site</h2>
          <ul className="plain-list">
            {MAIN_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
            <li>
              <Link href="/telecharger">Télécharger</Link>
            </li>
          </ul>
        </nav>
        <nav className="col-3" aria-label="Pied de page : informations légales">
          <h2 className="site-footer__title">Informations légales</h2>
          <ul className="plain-list">
            {LEGAL_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href}>{item.label}</Link>
              </li>
            ))}
            <li>
              <ManageCookiesButton />
            </li>
          </ul>
          {textsValidated() ? null : <p className="small">Textes en version provisoire, en attente de validation par un avocat.</p>}
        </nav>
        <div className="col-2">
          <h2 className="site-footer__title">Contact</h2>
          <ul className="plain-list">
            <li>
              <Link href="/contact">Nous écrire</Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
