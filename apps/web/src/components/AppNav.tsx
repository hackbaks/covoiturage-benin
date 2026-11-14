'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { activeTab, APP_TABS } from '@/lib/app-nav';

const icons: Record<string, ReactNode> = {
  '/app': <path d="M3 11 12 3l9 8v10h-6v-6H9v6H3z" />,
  '/app/reservations': <path d="M3 7h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zM9 7v12" />,
  '/app/conduire': <path d="M4 16V11l2-5h12l2 5v5M4 16h16M7 19v-3m10 3v-3M7 13h.01M17 13h.01" />,
  '/app/profil': <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-8 9a8 8 0 0 1 16 0" />,
};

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
                <svg className="app-nav__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="square" aria-hidden="true">
                  {icons[tab.href]}
                </svg>
                <span>{tab.label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
