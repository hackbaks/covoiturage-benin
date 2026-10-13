import { Reveal } from '@covoiturage/design-system/web/Reveal';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero, Section } from '@/components/layout';

export const metadata: Metadata = { title: 'Comment ça marche' };

const PASSENGER = [
  { title: 'Chercher', text: 'Vous saisissez départ, destination, date et nombre de places. La liste affiche le prix fixé par chaque conducteur, l’heure, le véhicule et les évaluations.' },
  { title: 'Réserver', text: 'Vous demandez une place. Le montant de la commission de la plateforme est affiché avant que vous confirmiez.' },
  { title: 'Payer', text: 'Le paiement s’effectue dans l’application, par Mobile Money. Vous recevez une confirmation.' },
  { title: 'Voyager puis évaluer', text: 'Vous retrouvez le conducteur au point de rendez-vous. Après le trajet, vous l’évaluez et il vous évalue.' },
] as const;

const DRIVER = [
  { title: 'Faire vérifier votre profil', text: 'Identité, permis et véhicule sont examinés par une personne de l’équipe avant la première publication.' },
  { title: 'Publier un trajet', text: 'Vous indiquez l’itinéraire, l’heure, les places et le prix que vous choisissez librement. La commission vous est indiquée avant de publier.' },
  { title: 'Accepter les réservations', text: 'Vous recevez les demandes et confirmez dans le délai affiché. Les paiements se font dans l’application.' },
  { title: 'Conduire puis évaluer', text: 'Vous faites le trajet prévu, puis évaluez vos passagers. Ils vous évaluent aussi.' },
] as const;

function Sequence({ title, id, steps }: { title: string; id: string; steps: ReadonlyArray<{ title: string; text: string }> }) {
  return (
    <>
      <Reveal>
        <h2 id={id}>{title}</h2>
      </Reveal>
      <ol className="cards cards--2 plain-list">
        {steps.map((step, i) => (
          <li key={step.title}>
            <Reveal delay={i * 55} className="card">
              <span className="step-number">{i + 1}</span>
              <h3>{step.title}</h3>
              <p>{step.text}</p>
            </Reveal>
          </li>
        ))}
      </ol>
    </>
  );
}

export default function HowItWorksPage() {
  return (
    <>
      <PageHero
        eyebrow="Le principe"
        title="Comment ça marche"
        lead="Un trajet, un conducteur qui fixe son prix, un passager qui paie dans l’application. Voici les étapes de chaque côté."
      />
      <Section titleId="passager" tone="subtle" width="editorial">
        <Sequence id="passager" title="Si vous êtes passager" steps={PASSENGER} />
      </Section>
      <Section titleId="conducteur" width="editorial">
        <Sequence id="conducteur" title="Si vous êtes conducteur" steps={DRIVER} />
      </Section>
      <Section titleId="prix" tone="subtle" width="editorial">
        <Reveal>
          <h2 id="prix">Le prix et la commission</h2>
          <p>
            Le conducteur fixe son prix ; la commission de la plateforme est affichée avant la réservation ; le paiement est sécurisé par Mobile Money. La plateforme ne calcule pas de prix à la place du conducteur.
          </p>
          <p>
            Les modalités exactes (taux de commission, reversement, remboursement) seront précisées avant l’ouverture et figureront dans les <Link href="/conditions">conditions d’utilisation</Link>, actuellement en version provisoire.
          </p>
          <div className="btn-row">
            <Link href="/telecharger" className="btn btn--primary">
              Télécharger l’application
            </Link>
            <Link href="/aide" className="btn">
              Consulter l’aide
            </Link>
          </div>
        </Reveal>
      </Section>
    </>
  );
}
