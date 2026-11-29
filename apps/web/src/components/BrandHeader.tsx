import { SITE_NAME, SITE_SLOGAN, SITE_TAGLINE } from '@/lib/site';

/** Bloc de marque des écrans d'entrée (connexion, première prise de contact) : nom, signature et mention, centrés. */
export function BrandHeader() {
  return (
    <header className="login-shell__brand">
      <p className="login-shell__name">{SITE_NAME}</p>
      <p className="login-shell__slogan">{SITE_SLOGAN}</p>
      <p className="login-shell__tag">{SITE_TAGLINE}</p>
    </header>
  );
}
