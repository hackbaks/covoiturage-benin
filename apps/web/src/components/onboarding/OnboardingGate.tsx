'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';
import { Loading } from '@/components/ui/kit';
import { isOnboardingPath } from '@/lib/onboarding';
import { needsOnboarding, useMe } from '@/lib/queries';

/**
 * Renvoie vers la première prise de contact tant que le profil est incomplet (prénom, consentement, textes à jour), et
 * en sort une fois terminée. Le serveur reste juge : il refuse de toute façon les actions sensibles sans acceptation.
 *
 * Aucun écran ne s'affiche avant de connaître le profil : sinon la page demandée chargerait ses données (et les afficherait
 * un instant) avant l'acceptation des textes. Si le profil est illisible (hors ligne), l'écran s'affiche et gère son erreur.
 */
export function OnboardingGate({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const me = useMe();
  const user = me.data;
  const required = needsOnboarding(user);

  useEffect(() => {
    if (!user) return;
    if (required && !isOnboardingPath(pathname)) router.replace('/app/bienvenue');
    if (!required && pathname === '/app/bienvenue') router.replace('/app');
  }, [user, required, pathname, router]);

  if (me.isPending) return <Loading />;
  if (user && required && !isOnboardingPath(pathname)) return <Loading />;
  return <>{children}</>;
}
