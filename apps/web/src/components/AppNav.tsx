'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { activeTab, APP_TABS } from '@/lib/app-nav';

/** Mêmes glyphes que les onglets de l'application mobile. */
const glyphs: Record<string, string> = { '/app': '🏠', '/app/reservations': '🎫', '/app/conduire': '🚗', '/app/profil': '👤' };

/** Navigation de l'espace connecté : barre d'onglets en bas sur téléphone, barre latérale sur grand écran. */
export function AppNav() {
  const current = activeTab(usePathname());
  return (
    <nav className="app-nav" aria-label="Navigation principale">
      <ul className="app-nav__list">
        {APP_TABS.map((tab) => {
          const active = current?.href === tab.href;
          return (
            <li key={tab.href}>
              <Link href={tab.href} className="app-nav__link" aria-current={active ? 'page' : undefined}>
                <span className="app-nav__icon" aria-hidden="true">
                  {glyphs[tab.href]}
                </span>
                <span>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
