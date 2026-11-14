import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/AppShell';
import { OnboardingGate } from '@/components/onboarding/OnboardingGate';
import { Providers } from '@/components/Providers';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/session';

export const dynamic = 'force-dynamic';

/**
 * Espace réservé aux utilisateurs connectés. Cette vérification n'est qu'un aiguillage : sans cookie de session on renvoie
 * vers la connexion. L'API reste seule juge des droits (un jeton refusé déconnecte via le relais).
 */
export default async function ConnectedLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  if (!jar.get(ACCESS_COOKIE) && !jar.get(REFRESH_COOKIE)) redirect('/app/connexion');
  return (
    <Providers>
      <AppShell>
        <OnboardingGate>{children}</OnboardingGate>
      </AppShell>
    </Providers>
  );
}
