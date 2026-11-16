'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { DOWNLOAD_HREF, MAIN_NAV, SITE_NAME } from '@/lib/site';

/** En-tête fixe, sans effet de verre. Sur mobile, le bouton « Menu » ouvre un panneau plein écran (cibles de 48 px). */
export function Header() {
  const pathname = usePathname() ?? '';
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  return (
    <header className="site-header" data-open={open ? 'true' : 'false'}>
      <div className="container site-header__bar">
        <Link href="/" className="brand" onClick={close}>
          {SITE_NAME}
        </Link>
        <button
          type="button"
          className="btn menu-button"
          aria-expanded={open}
          aria-controls="menu-principal"
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Fermer' : 'Menu'}
        </button>
        <nav id="menu-principal" className="site-nav" aria-label="Navigation principale">
          <ul className="site-nav__list">
            {MAIN_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} aria-current={pathname === item.href ? 'page' : undefined} onClick={close}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
          <Link href="/app" className="btn" onClick={close}>
            Ouvrir l&apos;application web
          </Link>
          <Link href={DOWNLOAD_HREF} className="btn btn--primary" onClick={close}>
            Télécharger l&apos;application
          </Link>
        </nav>
      </div>
    </header>
  );
}
