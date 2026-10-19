import type { Metadata } from 'next';
import Link from 'next/link';
import { Notice, PageHero, Section } from '@/components/layout';

export const metadata: Metadata = { title: 'Contact' };

/**
 * W10 : formulaire de contact. Le point d'envoi n'existe pas encore (aucune route d'API de contact) :
 * le formulaire est affiché mais son envoi est désactivé et signalé comme tel. Aucun Reveal.
 */
export default function ContactPage() {
  return (
    <>
      <PageHero eyebrow="Contact" title="Nous contacter" lead="Une question, un signalement, une demande sur vos données personnelles : écrivez-nous.">
        <Notice label="Envoi pas encore actif" tone="warning">
          <p>Le formulaire sera relié à notre messagerie avant l’ouverture du pilote. En attendant, vous pouvez utiliser l’aide de l’application. En cas de danger, appelez les secours.</p>
        </Notice>
      </PageHero>
      <Section titleId="formulaire" tone="subtle" width="editorial">
        <h2 id="formulaire">Votre message</h2>
        <form className="form-stack" method="post" aria-describedby="contact-delai">
          <div className="field">
            <label htmlFor="contact-nom">Nom</label>
            <input id="contact-nom" name="name" type="text" autoComplete="name" required />
          </div>
          <div className="field">
            <label htmlFor="contact-moyen">Adresse e-mail ou téléphone</label>
            <input id="contact-moyen" name="contact" type="text" autoComplete="email" required />
          </div>
          <div className="field">
            <label htmlFor="contact-sujet">Sujet</label>
            <select id="contact-sujet" name="topic" defaultValue="question">
              <option value="question">Question</option>
              <option value="signalement">Signalement</option>
              <option value="donnees">Mes données personnelles</option>
              <option value="autre">Autre</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="contact-message">Message</label>
            <textarea id="contact-message" name="message" required />
          </div>
          <div>
            <button type="submit" className="btn btn--primary" disabled aria-disabled="true">
              Envoyer (bientôt disponible)
            </button>
          </div>
        </form>
        <p id="contact-delai" className="small">
          Délai de réponse indicatif : [à confirmer]. Nous répondons aux demandes sur les données personnelles dans un délai de 30 jours.
        </p>
        <p className="small">
          Vos données servent uniquement à répondre à votre message. Voir la <Link href="/confidentialite">politique de confidentialité</Link> (version provisoire).
        </p>
      </Section>
    </>
  );
}
