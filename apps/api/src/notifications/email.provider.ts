import { Logger } from '@nestjs/common';

/**
 * Contrat d'envoi d'e-mail. Classe abstraite : sert de jeton d'injection.
 * AUCUN prestataire réel n'est branché (voir docs/NOTIFICATIONS.md) : l'implémentation fournie journalise seulement.
 */
export abstract class EmailProvider {
  abstract readonly name: string;
  /** `idempotencyKey` : un même envoi répété (réessai) ne doit produire qu'un seul e-mail chez le prestataire. */
  abstract send(to: string, subject: string, text: string, idempotencyKey?: string): Promise<void>;
}

/** Masque l'adresse pour les journaux : « ab***@domaine.bj ». */
export function maskEmail(address: string): string {
  const [local = '', domain = ''] = address.split('@');
  return `${local.slice(0, 2)}***@${domain}`;
}

/** Remplaçant de développement : journalise l'envoi (adresse masquée) sans rien expédier. */
export class ConsoleEmailProvider extends EmailProvider {
  readonly name = 'console';
  private readonly logger = new Logger('Email');
  readonly sent: { to: string; subject: string }[] = [];

  async send(to: string, subject: string): Promise<void> {
    this.sent.push({ to, subject });
    this.logger.log(`E-mail simulé à ${maskEmail(to)} : ${subject}`);
  }
}
