import type { Metadata } from 'next';
import { Notice, PageHero, Section } from '@/components/layout';

export const metadata: Metadata = { title: "Télécharger l'application" };

/** W09 : boutons Android / iOS (maquettes non actives), code QR de démonstration. */
export default function DownloadPage() {
  return (
    <>
      <PageHero eyebrow="Application" title="Télécharger l’application" lead="Réservez, publiez vos trajets et payez par Mobile Money depuis votre téléphone.">
        <Notice label="Bientôt disponible">
          <p>L’application est en phase pilote. Les liens des boutiques ne sont pas encore actifs : les boutons ci-dessous sont des maquettes.</p>
        </Notice>
      </PageHero>
      <Section titleId="boutiques" tone="subtle" width="editorial">
        <h2 id="boutiques">Choisissez votre téléphone</h2>
        <div className="grid-12">
          <div className="col-6">
            <h3>Android</h3>
            <p>Disponible sur Google Play au lancement du pilote.</p>
            <button type="button" className="btn" disabled aria-disabled="true">
              Google Play : bientôt
            </button>
          </div>
          <div className="col-6">
            <h3>iPhone</h3>
            <p>Disponible sur l’App Store au lancement du pilote.</p>
            <button type="button" className="btn" disabled aria-disabled="true">
              App Store : bientôt
            </button>
          </div>
        </div>
      </Section>
      <Section titleId="qr" width="editorial">
        <h2 id="qr">Code QR</h2>
        <figure className="photo-placeholder">
          <div className="photo-placeholder__box" role="img" aria-label="Code QR de démonstration, non fonctionnel">
            Code QR de démonstration
          </div>
          <figcaption className="small">Ce code est un espace réservé : il ne mène nulle part.</figcaption>
        </figure>
      </Section>
    </>
  );
}
