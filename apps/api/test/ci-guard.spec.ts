/**
 * Garde-fou : en CI, les tests d'intégration sur base de données DOIVENT s'exécuter.
 * Sans cela, une variable d'environnement non transmise (Turbo filtre l'environnement des tâches) ferait
 * passer 80 tests en « ignorés » tout en affichant un succès.
 */
describe('configuration de la CI', () => {
  const inCi = !!process.env.CI;

  (inCi ? it : it.skip)('active les tests d’intégration sur base de données', () => {
    expect(process.env.RUN_DB_TESTS).toBe('1');
  });

  (inCi ? it : it.skip)('dispose de l’adresse de la base', () => {
    expect(process.env.DATABASE_URL).toMatch(/^postgres(ql)?:\/\//);
  });
});
