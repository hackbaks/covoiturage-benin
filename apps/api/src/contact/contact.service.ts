import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env';
import { EmailProvider } from '../notifications/email.provider';

export const CONTACT_TOPICS = ['question', 'signalement', 'donnees', 'autre'] as const;
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

const TOPIC_LABEL: Record<ContactTopic, string> = { question: 'Question', signalement: 'Signalement', donnees: 'Données personnelles', autre: 'Autre' };

/** Une seule ligne, sans saut de ligne (empêche l'injection d'en-têtes d'e-mail), bornée. */
export const oneLine = (text: string, max: number): string => text.replace(/[\r\n\t]+/g, ' ').trim().slice(0, max);

/**
 * Formulaire de contact du site : transmet le message par e-mail à CONTACT_EMAIL (boîte de l'exploitant). Aucune donnée n'est conservée
 * en base : le message vit dans la boîte e-mail, avec la durée de conservation qu'elle impose (à citer dans la politique de confidentialité).
 */
@Injectable()
export class ContactService {
  private readonly logger = new Logger('Contact');

  constructor(
    private readonly email: EmailProvider,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async send(input: { name: string; contact: string; topic: ContactTopic; message: string }): Promise<void> {
    const to = this.config.get('CONTACT_EMAIL', { infer: true });
    if (!to) throw new ServiceUnavailableException("Le formulaire de contact n'est pas disponible pour le moment.");
    const subject = `[Contact ${TOPIC_LABEL[input.topic]}] ${oneLine(input.name, 60)}`;
    const text = [`Nom : ${oneLine(input.name, 80)}`, `Joindre : ${oneLine(input.contact, 120)}`, `Sujet : ${TOPIC_LABEL[input.topic]}`, '', input.message.slice(0, 2000)].join('\n');
    // Message interne : pas de mention de désinscription (ce n'est pas un e-mail envoyé à un utilisateur).
    await this.email.send(to, subject, text, undefined, { unsubscribeFooter: false });
    this.logger.log(`Message de contact transmis (${input.topic})`);
  }
}
