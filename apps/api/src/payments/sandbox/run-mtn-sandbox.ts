import { callbackToken } from '../connectors/webhook-signature';
import { MtnSandbox } from './mtn-sandbox';

/**
 * Lance le bac à sable MTN pour le développement local :  `pnpm --filter @covoiturage/api sandbox:mtn`.
 * Affiche les variables d'environnement à placer dans `apps/api/.env`. Aucun secret réel : tout est factice.
 */
async function main() {
  const sandbox = new MtnSandbox({ currency: 'XOF', targetEnvironment: 'sandbox' });
  const port = Number(process.env.SANDBOX_PORT ?? 4010);
  const base = await sandbox.start(port);
  const secret = 'sandbox-webhook-secret-0123456789abcdef';
  const { collection, disbursement } = sandbox.credentials;
  console.log(`Bac à sable MTN MoMo : ${base}\n`);
  console.log(
    [
      'PAYMENT_PROVIDER=mtn',
      `PAYMENT_WEBHOOK_SECRET=${secret}`,
      `MTN_BASE_URL=${base}`,
      'MTN_TARGET_ENVIRONMENT=sandbox',
      'MTN_CURRENCY=XOF',
      `MTN_COLLECTION_SUBSCRIPTION_KEY=${collection.subscriptionKey}`,
      `MTN_COLLECTION_API_USER=${collection.apiUser}`,
      `MTN_COLLECTION_API_KEY=${collection.apiKey}`,
      `MTN_DISBURSEMENT_SUBSCRIPTION_KEY=${disbursement.subscriptionKey}`,
      `MTN_DISBURSEMENT_API_USER=${disbursement.apiUser}`,
      `MTN_DISBURSEMENT_API_KEY=${disbursement.apiKey}`,
      `# jeton de rappel : ${callbackToken(secret, 'mtn')}`,
    ].join('\n'),
  );
  console.log('\nNuméros de test : …0000 solde insuffisant, …0002 en attente (jamais validé), …0003 refusé, autres : réussi.');
  process.on('SIGINT', () => void sandbox.stop().then(() => process.exit(0)));
}
void main();
