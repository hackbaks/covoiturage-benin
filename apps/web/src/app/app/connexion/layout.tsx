import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { CookieBanner } from '@/components/CookieBanner';
import { DemoLoginHint } from '@/components/DemoRibbon';
import { BrandHeader } from '@/components/BrandHeader';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Écrans de connexion : sans barre d'onglets, centrés. Un utilisateur déjà connecté est renvoyé à l'accueil. */
export default async function LoginLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  if (jar.get(ACCESS_COOKIE) || jar.get(REFRESH_COOKIE)) redirect('/app');
  return (
    <div className="login-shell">
      <BrandHeader />
      <main id="contenu" className="login-shell__main">
        {children}
      </main>
      <DemoLoginHint />
      <CookieBanner />
    </div>
  );
}
