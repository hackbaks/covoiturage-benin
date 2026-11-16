'use client';

import { ChevronLeft } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { isTabRoot, parentOf, screenTitle } from '@/lib/app-nav';

/**
 * Barre de titre de l'écran courant sur téléphone (masquée sur grand écran, où la page porte son propre titre).
 * Sur un écran racine : le titre seul. Sur un sous-écran : bouton Retour (historique si l'on vient de l'application, sinon écran parent) et titre.
 */
export function AppHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const root = isTabRoot(pathname);
  const bare = pathname.startsWith('/app/bienvenue');
  const back = !root && !bare;
  const parent = parentOf(pathname);

  function onBack(e: MouseEvent<HTMLAnchorElement>) {
    // Retour réel si la page précédente est dans l'application ; sinon l'adresse parente (ouverture directe, lien partagé).
    if (typeof window !== 'undefined' && window.history.length > 1 && document.referrer.startsWith(window.location.origin + '/app')) {
      e.preventDefault();
      router.back();
    }
  }

  return (
    <header className="app-header">
      {back ? (
        <Link href={parent} className="app-header__back" aria-label="Retour" onClick={onBack}>
          <ChevronLeft size={24} strokeWidth={1.75} aria-hidden="true" />
        </Link>
      ) : null}
      <p className="app-header__title">{screenTitle(pathname)}</p>
    </header>
  );
}
