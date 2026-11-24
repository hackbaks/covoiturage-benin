import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactForm } from '@/components/ContactForm';
import { Notice, PageHero, Section } from '@/components/layout';

export const metadata: Metadata = { title: 'Contact' };

/**
 * W10 : formulaire de contact, envoyé par e-mail à l'exploitant (POST /contact de l'API, CONTACT_EMAIL). Aucun Reveal.
 */
export default function ContactPage() {
  return (
    <>
      <PageHero eyebrow="Contact" title="Nous contacter" lead="Une question, un signalement, une demande sur vos données personnelles : écrivez-nous.">
        <Notice label="En cas de danger" tone="warning">
          <p>Ce formulaire n’est pas un service d’urgence. En cas de danger, appelez directement les secours.</p>
        </Notice>
      </PageHero>
      <Section titleId="formulaire" tone="subtle" width="editorial">
        <h2 id="formulaire">Votre message</h2>
        <ContactForm />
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
