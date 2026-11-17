import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { CookieBanner } from '@/components/CookieBanner';
import { SITE_DESCRIPTOR, SITE_NAME, SITE_SLOGAN } from '@/lib/site';
import { ACCESS_COOKIE, REFRESH_COOKIE } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Écrans de connexion : sans barre d'onglets, centrés. Un utilisateur déjà connecté est renvoyé à l'accueil. */
export default async function LoginLayout({ children }: { children: ReactNode }) {
  const jar = await cookies();
  if (jar.get(ACCESS_COOKIE) || jar.get(REFRESH_COOKIE)) redirect('/app');
  return (
    <div className="login-shell">
      <header className="login-shell__brand">
        <p className="login-shell__name">{SITE_NAME}</p>
        <p className="login-shell__tag">
          {SITE_DESCRIPTOR} · {SITE_SLOGAN}
        </p>
      </header>
      <main id="contenu" className="login-shell__main">
        {children}
      </main>
      <CookieBanner />
    </div>
  );
}
