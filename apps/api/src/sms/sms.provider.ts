import { Injectable, Logger } from '@nestjs/common';

/** Contrat commun à tous les fournisseurs SMS (Twilio, fournisseur local, etc.). */
export abstract class SmsProvider {
  abstract send(phone: string, message: string): Promise<void>;
}

/**
 * Fournisseur de développement : écrit le SMS dans les logs pour pouvoir tester l'OTP.
 * Refusé en production par la validation de configuration ; hors développement,
 * les codes à 6 chiffres sont masqués au cas où.
 */
@Injectable()
export class ConsoleSmsProvider extends SmsProvider {
  private readonly logger = new Logger('ConsoleSms');

  async send(phone: string, message: string): Promise<void> {
    const visible = process.env.NODE_ENV === 'development' ? message : message.replace(/\d{6}/g, '******');
    this.logger.warn(`[SMS simulé] ${phone}: ${visible}`);
  }
}
