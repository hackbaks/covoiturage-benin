import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero } from '@/components/layout';

export const metadata: Metadata = { title: 'Maintenance', robots: { index: false } };

/** W11 : page de maintenance, vers laquelle une redirection d'exploitation peut pointer. */
export default function MaintenancePage() {
  return (
    <PageHero eyebrow="Maintenance" title="Nous revenons bientôt." lead="Le site est momentanément indisponible pour une opération d’entretien. Vos réservations déjà confirmées ne sont pas affectées.">
      <p>
        Si vous êtes en route et avez besoin d’aide, utilisez l’application ou appelez les secours en cas de danger. Pour toute question : <Link href="/contact">page Contact</Link>.
      </p>
      <div className="btn-row">
        <Link href="/" className="btn btn--primary">
          Réessayer
        </Link>
      </div>
    </PageHero>
  );
}
