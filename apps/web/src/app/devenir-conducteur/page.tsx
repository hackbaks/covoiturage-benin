import { Reveal } from '@covoiturage/design-system/web/Reveal';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DocumentRequirementsList } from '@/components/DocumentRequirements';
import { Notice, PageHero, Section } from '@/components/layout';
import { loadDocumentsByCountry } from '@/lib/stage8-api';

export const metadata: Metadata = { title: 'Devenir conducteur' };

const VERIFICATION = [
  { title: 'Identité', text: 'Vous transmettez une pièce d’identité, examinée par une personne de l’équipe.' },
  { title: 'Permis', text: 'Votre permis de conduire doit être valide.' },
  { title: 'Véhicule', text: 'Vous indiquez votre véhicule et transmettez sa carte grise et son attestation d’assurance.' },
  { title: 'Validation', text: 'Une personne de l’équipe valide votre profil. Vous pouvez alors publier votre premier trajet.' },
] as const;

export const dynamic = 'force-dynamic';

export default async function BecomeDriverPage() {
  const documents = await loadDocumentsByCountry();
  return (
    <>
      <PageHero
        eyebrow="Conducteurs"
        title="Devenir conducteur"
        lead="Vous faites déjà la route ? Publiez vos trajets, fixez votre prix et rencontrez des passagers vérifiés."
      />

      <Section titleId="conditions" tone="subtle" width="editorial">
        <Reveal>
          <h2 id="conditions">Ce qu’il faut avoir</h2>
          <ul>
            <li>Un permis de conduire valide.</li>
            <li>Un véhicule en règle : carte grise, contrôle technique si requis.</li>
            <li>Une assurance couvrant le transport de passagers [à confirmer avec l’assureur].</li>
            <li>Être majeur et disposer d’un numéro de téléphone pour recevoir les codes.</li>
          </ul>
        </Reveal>
      </Section>

      <Section titleId="pieces" width="editorial">
        <Reveal>
          <h2 id="pieces">Les pièces exigées dans votre pays</h2>
          <DocumentRequirementsList result={documents} />
          <p>
            <Link href="/pieces-conducteurs">Voir la page dédiée aux pièces demandées</Link>
          </p>
        </Reveal>
      </Section>

      <Section titleId="verification" tone="subtle" width="editorial">
        <Reveal>
          <h2 id="verification">La vérification en 4 étapes</h2>
          <p className="section-intro">Durée indicative : [à confirmer]. Un document manquant ou expiré peut retarder la validation.</p>
        </Reveal>
        <ol className="cards cards--2 plain-list">
          {VERIFICATION.map((step, i) => (
            <li key={step.title}>
              <Reveal delay={i * 55} className="card">
                <span className="step-number">{i + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.text}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </Section>

      <Section titleId="prix" width="editorial">
        <Reveal>
          <h2 id="prix">Votre prix, la commission, votre paiement</h2>
          <p>
            Vous fixez librement le prix de chaque trajet. La commission de la plateforme vous est affichée avant la publication ; le paiement du passager est sécurisé par Mobile Money et le montant vous est reversé après le trajet.
          </p>
          <Notice label="À confirmer" tone="warning">
            <p>
              Le taux de commission, le délai de reversement et le traitement fiscal des sommes perçues ne sont pas encore arrêtés. Ils seront validés avec des professionnels avant l’ouverture. Nous ne présentons pas le covoiturage comme un revenu garanti.
            </p>
          </Notice>
        </Reveal>
      </Section>

      <Section titleId="charte" width="editorial">
        <Reveal>
          <h2 id="charte">La charte du conducteur</h2>
          <p>Elle fixe vos engagements : conduite responsable, ponctualité, respect des passagers, véhicule en règle. Extrait du projet actuel :</p>
          <ul>
            <li>Je ne conduis pas sous l’emprise d’alcool, de drogue ou de fatigue.</li>
            <li>J’arrive au point de rendez-vous convenu et je préviens en cas de retard.</li>
            <li>Je respecte les passagers et ne les discrimine pas.</li>
          </ul>
          <p>
            <Link href="/charte">Lire la charte du conducteur</Link> (version provisoire, à actualiser avec le modèle de prix libre).
          </p>
          <div className="btn-row">
            <Link href="/telecharger" className="btn btn--primary">
              Télécharger l’application
            </Link>
          </div>
        </Reveal>
      </Section>
    </>
  );
}
