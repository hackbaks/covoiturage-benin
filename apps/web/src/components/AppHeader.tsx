'use client';

import { usePathname } from 'next/navigation';
import { activeTab } from '@/lib/app-nav';

/** Barre de titre de l'écran courant sur téléphone (comme l'en-tête des onglets du mobile). Masquée sur grand écran. */
export function AppHeader() {
  const tab = activeTab(usePathname());
  return (
    <header className="app-header">
      <p className="app-header__title">{tab?.label ?? 'Covoiturage'}</p>
    </header>
  );
}
