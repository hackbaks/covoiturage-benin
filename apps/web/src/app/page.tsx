import { Reveal } from '@covoiturage/design-system/web/Reveal';
import Link from 'next/link';
import { Faq } from '@/components/Faq';
import { Notice, Section } from '@/components/layout';
import { SearchForm } from '@/components/SearchForm';
import { DemoBadge, TripCard } from '@/components/TripCard';
import { DEMO_TRIPS } from '@/data/demo-trips';
import { FAQ } from '@/data/faq';

const STEPS = [
  { title: 'Cherchez', text: 'Indiquez votre départ, votre destination et la date. Vous voyez le prix fixé par le conducteur et les avis laissés par les autres passagers.' },
  { title: 'Réservez et payez', text: 'La commission de la plateforme est affichée avant la réservation. Vous payez dans l’application, par Mobile Money.' },
  { title: 'Voyagez', text: 'Retrouvez le conducteur au point de rendez-vous. Après le trajet, chacun évalue l’autre.' },
] as const;

export default function HomePage() {
  return (
    <>
      <section className="section section--hero" aria-labelledby="titre-page">
        <div className="container container--editorial">
          <p className="eyebrow">Pilote : Porto-Novo ↔ Cotonou</p>
          <h1 id="titre-page" className="display">
            Partagez le trajet que vous faites déjà.
          </h1>
          <p className="lead">
            Conducteurs et passagers se retrouvent pour faire la route ensemble. Le conducteur fixe son prix, la commission est affichée avant la réservation, le paiement se fait dans l’application.
          </p>
          <SearchForm idPrefix="accueil" />
          <p className="small muted">Le service est en phase pilote : il couvre pour l’instant la liaison entre Porto-Novo et Cotonou.</p>
        </div>
      </section>

      <Section titleId="reperes" tone="subtle" width="editorial">
        <Reveal>
          <h2 id="reperes">Les repères du pilote</h2>
          <ul className="proof">
            <li>
              <span className="proof__value">2</span> villes ouvertes : Porto-Novo et Cotonou.
            </li>
            <li>
              <span className="proof__value">4</span> étapes pour vérifier un conducteur avant son premier trajet.
            </li>
            <li>
              <span className="proof__value">3</span> étapes pour réserver : chercher, payer, voyager.
            </li>
          </ul>
          <p className="small muted">Ces repères décrivent le fonctionnement du pilote. Les statistiques d’usage seront publiées quand elles existeront.</p>
        </Reveal>
      </Section>

      <Section titleId="principe" width="editorial">
        <Reveal>
          <h2 id="principe">Comment ça marche</h2>
          <p className="section-intro">Trois étapes, sans intermédiaire inutile. Le détail est expliqué sur la page <Link href="/comment-ca-marche">Comment ça marche</Link>.</p>
        </Reveal>
        <ol className="cards cards--3 plain-list">
          {STEPS.map((step, i) => (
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

      <Section titleId="deux-profils" tone="subtle" width="editorial">
        <Reveal>
          <h2 id="deux-profils">Pour les passagers, pour les conducteurs</h2>
        </Reveal>
        <div className="cards cards--2">
          <Reveal className="card">
            <h3>Passagers</h3>
            <p>Vous voyez le prix, les évaluations et le véhicule avant de réserver. L’identité du conducteur et son véhicule ont été vérifiés par une personne de l’équipe.</p>
            <p>
              <Link href="/recherche">Chercher un trajet</Link>
            </p>
          </Reveal>
          <Reveal delay={55} className="card">
            <h3>Conducteurs</h3>
            <p>Vous publiez les trajets que vous faites et vous fixez librement votre prix. La plateforme prélève une commission, que vous connaissez avant de publier.</p>
            <p>
              <Link href="/devenir-conducteur">Devenir conducteur</Link>
            </p>
          </Reveal>
        </div>
      </Section>

      <Section titleId="prix" width="editorial">
        <Reveal>
          <h2 id="prix">Prix, commission et paiement</h2>
          <p className="section-intro">
            Le conducteur fixe son prix ; la commission de la plateforme est affichée avant la réservation ; le paiement est sécurisé par Mobile Money.
          </p>
          <ul>
            <li>Le prix par place est celui que le conducteur a choisi. La plateforme n’en impose pas.</li>
            <li>La commission est un montant clair, visible avant que vous confirmiez.</li>
            <li>Le paiement s’effectue dans l’application ; vous n’avez pas à remettre d’argent en main propre.</li>
          </ul>
          <Notice label="Cadre en cours de validation">
            <p>Les conditions détaillées (remboursement en cas d’annulation, calendrier de reversement) sont en cours de rédaction avec des professionnels et ne sont pas encore définitives.</p>
          </Notice>
        </Reveal>
      </Section>

      <Section titleId="securite" tone="subtle" width="editorial">
        <Reveal>
          <h2 id="securite">Sécurité et vérification</h2>
          <div className="grid-12">
            <div className="col-6">
              <h3>Ce que nous faisons</h3>
              <ul>
                <li>Une personne vérifie l’identité et le permis des conducteurs.</li>
                <li>Les véhicules sont identifiés et leurs documents contrôlés.</li>
                <li>Après chaque trajet, conducteur et passager s’évaluent.</li>
                <li>Vous pouvez signaler ou bloquer un membre, et partager votre trajet avec un proche.</li>
              </ul>
            </div>
            <div className="col-6">
              <h3>Ce que nous ne promettons pas</h3>
              <ul>
                <li>Nous ne garantissons pas l’absence d’incident : la vérification réduit les risques, elle ne les supprime pas.</li>
                <li>Notre équipe ne peut pas intervenir sur place. En cas de danger, appelez les secours.</li>
                <li>Nous ne sommes pas transporteur : le trajet est partagé entre particuliers.</li>
              </ul>
            </div>
          </div>
          <p>
            <Link href="/securite">Lire le détail des mesures de sécurité</Link>
          </p>
        </Reveal>
      </Section>

      <Section titleId="trajets" width="editorial">
        <h2 id="trajets">Trajets du moment</h2>
        <p>
          <DemoBadge /> <span className="small">Exemples fictifs pour illustrer l’affichage. Aucun de ces conducteurs n’existe.</span>
        </p>
        <div className="cards cards--3">
          {DEMO_TRIPS.slice(0, 3).map((trip) => (
            <TripCard key={trip.id} trip={trip} />
          ))}
        </div>
      </Section>

      <Section titleId="questions" tone="subtle" width="editorial">
        <h2 id="questions">Questions fréquentes</h2>
        <Faq items={FAQ.slice(0, 4)} />
        <p>
          <Link href="/aide">Voir toutes les questions</Link>
        </p>
      </Section>

      <Section titleId="appel" width="editorial">
        <h2 id="appel">Prêt à partager la route ?</h2>
        <p className="section-intro">Téléchargez l’application pour réserver, publier un trajet et payer par Mobile Money.</p>
        <div className="btn-row">
          <Link href="/telecharger" className="btn btn--primary">
            Télécharger l’application
          </Link>
          <Link href="/recherche" className="btn">
            Chercher un trajet
          </Link>
        </div>
      </Section>
    </>
  );
}
