'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Car, House, Ticket, UserRound, type LucideIcon } from 'lucide-react';
import { activeTab, APP_TABS, isBareScreen, isTabRoot } from '@/lib/app-nav';

/** Icônes Lucide des onglets (traits fins, comme dans l'application mobile). */
const icons: Record<string, LucideIcon> = { '/app': House, '/app/reservations': Ticket, '/app/conduire': Car, '/app/profil': UserRound };

/** Navigation de l'espace connecté : barre d'onglets en bas sur téléphone, barre latérale sur grand écran. */
export function AppNav() {
  const pathname = usePathname();
  const current = activeTab(pathname);
  // Téléphone : la barre n'existe que sur les quatre écrans racines (comme les onglets du mobile) ; grand écran : barre latérale toujours là.
  const mode = isBareScreen(pathname) ? ' app-nav--bare' : isTabRoot(pathname) ? '' : ' app-nav--sub';
  return (
    <nav className={`app-nav${mode}`} aria-label="Navigation principale">
      <ul className="app-nav__list">
        {APP_TABS.map((tab) => {
          const active = current?.href === tab.href;
          const Icon = icons[tab.href];
          return (
            <li key={tab.href}>
              <Link href={tab.href} className="app-nav__link" aria-current={active ? 'page' : undefined}>
                <span className="app-nav__icon" aria-hidden="true">
                  <Icon size={22} strokeWidth={active ? 2.25 : 1.75} />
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
