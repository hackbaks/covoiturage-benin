import { Logger } from '@nestjs/common';

/**
 * Contrat d'envoi d'e-mail. Classe abstraite : sert de jeton d'injection.
 * AUCUN prestataire réel n'est branché (voir docs/NOTIFICATIONS.md) : l'implémentation fournie journalise seulement.
 */
export abstract class EmailProvider {
  abstract readonly name: string;
  abstract send(to: string, subject: string, text: string): Promise<void>;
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
  /** Mémoire de développement et de test (le texte contient le code de confirmation) : jamais journalisée. */
  readonly sent: { to: string; subject: string; text: string }[] = [];

  async send(to: string, subject: string, text = ''): Promise<void> {
    this.sent.push({ to, subject, text });
    this.logger.log(`E-mail simulé à ${maskEmail(to)} : ${subject}`);
  }
}
