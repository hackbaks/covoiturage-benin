import { Reveal } from '@covoiturage/design-system/web/Reveal';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Notice, PageHero, Section } from '@/components/layout';

export const metadata: Metadata = { title: 'Sécurité' };

const MEASURES = [
  { title: 'Identités vérifiées', text: 'Une personne de l’équipe examine l’identité des conducteurs avant leur premier trajet.' },
  { title: 'Véhicules vérifiés', text: 'Le véhicule est identifié et ses documents sont contrôlés. Un document expiré peut entraîner une suspension.' },
  { title: 'Évaluations réciproques', text: 'Après chaque trajet, conducteur et passager s’évaluent. Les notes sont visibles avant la réservation.' },
  { title: 'Partage de trajet', text: 'Vous pouvez partager votre trajet avec un proche, qui suit votre progression.' },
  { title: 'Signalement et blocage', text: 'Vous pouvez signaler un comportement ou bloquer un membre. Chaque signalement est examiné par une personne.' },
  { title: 'Alerte d’urgence', text: 'Un bouton d’alerte prévient vos contacts de confiance et notre équipe. Il ne remplace pas les secours.' },
  { title: 'Paiement par Mobile Money', text: 'Le paiement se fait dans l’application : pas d’espèces à remettre en main propre.' },
] as const;

export default function SecurityPage() {
  return (
    <>
      <PageHero
        eyebrow="Sécurité"
        title="Sécurité et vérification"
        lead="Ce que nous faisons pour réduire les risques, et ce que nous ne pouvons pas promettre."
      />

      <Section titleId="mesures" tone="subtle" width="editorial">
        <Reveal>
          <h2 id="mesures">Les mesures en place</h2>
        </Reveal>
        <ul className="cards cards--3 plain-list">
          {MEASURES.map((m, i) => (
            <li key={m.title}>
              <Reveal delay={(i % 3) * 55} className="card">
                <h3>{m.title}</h3>
                <p>{m.text}</p>
              </Reveal>
            </li>
          ))}
        </ul>
      </Section>

      <Section titleId="limites" width="editorial">
        <h2 id="limites">Ce que nous ne promettons pas</h2>
        <Notice label="Important : en cas de danger" tone="warning">
          <p>
            Notre équipe ne peut pas intervenir sur place. Si vous êtes en danger, appelez vous-même les services de secours. L’alerte de l’application informe vos contacts et notre équipe, mais elle ne remplace pas un appel d’urgence.
          </p>
        </Notice>
        <Reveal>
          <ul>
            <li>La vérification réduit les risques ; elle ne garantit pas l’absence d’incident.</li>
            <li>Nous ne sommes pas transporteur : le trajet est partagé entre particuliers et le conducteur répond de sa conduite et de son véhicule.</li>
            <li>La couverture d’assurance est en cours de confirmation avec les assureurs.</li>
          </ul>
          <p>
            Une question ? Consultez l’<Link href="/aide">aide</Link> ou <Link href="/contact">écrivez-nous</Link>.
          </p>
        </Reveal>
      </Section>
    </>
  );
}
