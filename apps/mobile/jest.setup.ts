import { configure } from '@testing-library/react-native';

// Sous couverture ou à froid (transformation Babel), les écrans mettent plus de 1 s à se rendre :
// on relève les délais par défaut plutôt que de modifier ou d'ignorer les tests.
configure({ asyncUtilTimeout: 8000 });
jest.setTimeout(30000);

// expo-crypto est natif : en test, il s'appuie sur le générateur cryptographique de Node.
jest.mock('expo-crypto', () => {
  const nodeCrypto = jest.requireActual<typeof import('node:crypto')>('node:crypto');
  return {
    getRandomBytes: (n: number) => new Uint8Array(nodeCrypto.randomBytes(n)),
    randomUUID: () => nodeCrypto.randomUUID(),
  };
});
