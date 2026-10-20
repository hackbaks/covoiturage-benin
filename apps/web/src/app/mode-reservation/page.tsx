import { Reveal } from '@covoiturage/design-system/web/Reveal';
import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHero, Section } from '@/components/layout';
import { BOOKING_MODE_LABELS } from '@/lib/stage8-format';

export const metadata: Metadata = { title: 'Mode de réservation' };

const MODES = [
  {
    key: 'AUTOMATIC',
    passenger: 'Votre demande est acceptée dès qu’elle est transmise au conducteur, tant qu’il reste des places. Sur un trajet payant, c’est après la mise en séquestre de votre paiement.',
    driver: 'Vous n’avez rien à faire pour chaque demande : elle est acceptée d’office tant qu’il reste des places. S’il n’y a plus de place, la demande reste à décider par vous.',
  },
  {
    key: 'MANUAL',
    passenger: 'Le conducteur accepte ou refuse votre demande dans le délai prévu. Vous êtes informé de sa décision.',
    driver: 'Vous acceptez ou refusez chaque demande dans le délai prévu.',
  },
] as const;

/** D3 : textes factuels, alignés sur docs/MODE_DE_RESERVATION.md. */
export default function BookingModePage() {
  return (
    <>
      <PageHero
        eyebrow="Réservation"
        title="Mode de réservation expliqué"
        lead="Chaque trajet porte son mode de réservation, choisi par le conducteur : confirmation immédiate ou sur demande. Il est indiqué sur la recherche et sur la fiche du trajet."
      />
      <Section titleId="modes" tone="subtle" width="editorial">
        <h2 id="modes">Les deux modes</h2>
        <div className="cards cards--2">
          {MODES.map((m, i) => (
            <Reveal key={m.key} delay={i * 55} className="card">
              <span className="badge">{BOOKING_MODE_LABELS[m.key]}</span>
              <h3 style={{ marginTop: 'var(--space-3)' }}>{BOOKING_MODE_LABELS[m.key]}</h3>
              <h4 style={{ fontSize: 'var(--text-h6)' }}>Pour le passager</h4>
              <p>{m.passenger}</p>
              <h4 style={{ fontSize: 'var(--text-h6)' }}>Pour le conducteur</h4>
              <p>{m.driver}</p>
            </Reveal>
          ))}
        </div>
      </Section>
      <Section titleId="a-savoir" width="editorial">
        <Reveal>
          <h2 id="a-savoir">À savoir</h2>
          <ul>
            <li>Le mode est propre à chaque trajet. Le conducteur peut le changer avant le départ ; le changement vaut pour les nouvelles demandes.</li>
            <li>Votre réservation garde le mode que vous avez vu au moment de la demande.</li>
            <li>Les places ne sont pas bloquées avant l’acceptation : en mode confirmation immédiate, si deux passagers demandent la dernière place en même temps, un seul est accepté. L’autre reste en attente et est remboursé s’il avait payé.</li>
          </ul>
          <p>
            En cas d’annulation, voir les <Link href="/regles-annulation">règles d’annulation</Link>.
          </p>
        </Reveal>
      </Section>
    </>
  );
}
