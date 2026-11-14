import Link from 'next/link';
import { PageHero } from '@/components/layout';
import { SiteChrome } from '@/components/SiteChrome';

/** W11 : erreur 404, courte et utile. Hors du groupe (site) pour couvrir toute adresse inconnue : elle porte donc son habillage. */
export default function NotFound() {
  return (
    <SiteChrome>
      <PageHero eyebrow="Erreur 404" title="Cette page est introuvable." lead="Le lien est peut-être ancien ou mal saisi.">
        <div className="btn-row">
          <Link href="/" className="btn btn--primary">
            Retour à l’accueil
          </Link>
          <Link href="/recherche" className="btn">
            Chercher un trajet
          </Link>
          <Link href="/aide" className="btn">
            Consulter l’aide
          </Link>
        </div>
      </PageHero>
    </SiteChrome>
  );
}
