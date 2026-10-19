import { createHmac } from 'crypto';

/**
 * Dérive une clé propre à un usage à partir du secret principal : un même secret ne sert jamais directement à deux
 * usages (jeton de rappel d'opérateur, code de vérification du compte de reversement…). Changer le libellé change la clé.
 */
export function deriveKey(master: string, purpose: string): string {
  return createHmac('sha256', master).update(`covoiturage:derive:v1:${purpose}`).digest('hex');
}
