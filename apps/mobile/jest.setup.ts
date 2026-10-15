import { configure } from '@testing-library/react-native';

// Sous couverture ou à froid (transformation Babel), les écrans mettent plus de 1 s à se rendre :
// on relève les délais par défaut plutôt que de modifier ou d'ignorer les tests.
configure({ asyncUtilTimeout: 8000 });
jest.setTimeout(30000);
