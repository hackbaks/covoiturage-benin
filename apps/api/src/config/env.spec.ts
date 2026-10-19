import { validateEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
};

/** Configuration MTN complète et conforme à la production (aucun secret réel : valeurs factices de test). */
const mtn = {
  PAYMENT_PROVIDER: 'mtn', PAYMENT_WEBHOOK_SECRET: 'w'.repeat(32), MTN_BASE_URL: 'https://momodeveloper.mtn.example', MTN_TARGET_ENVIRONMENT: 'mtnbenin',
  MTN_COLLECTION_SUBSCRIPTION_KEY: 'k', MTN_COLLECTION_API_USER: 'u', MTN_COLLECTION_API_KEY: 'a',
  MTN_DISBURSEMENT_SUBSCRIPTION_KEY: 'k', MTN_DISBURSEMENT_API_USER: 'u', MTN_DISBURSEMENT_API_KEY: 'a',
};

describe('validateEnv', () => {
  it('applique les valeurs par défaut', () => {
    const env = validateEnv(base);
    expect(env.PORT).toBe(3000);
    expect(env.OTP_TTL_SECONDS).toBe(300);
  });

  it('refuse le fournisseur SMS console en production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow('interdit en production');
  });

  it('exige URL et jeton avec SMS_PROVIDER=http, et est accepté en production', () => {
    expect(() => validateEnv({ ...base, SMS_PROVIDER: 'http' })).toThrow('SMS_API_URL');
    const prod = { ...base, NODE_ENV: 'production', TRUST_PROXY: '1', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', ...mtn, LEGAL_TEXTS_VALIDATED: 'true' };
    expect(() => validateEnv(prod)).not.toThrow();
  });

  it('refuse un point d’accès SMS en clair (http) en production', () => {
    const prod = { ...base, NODE_ENV: 'production', TRUST_PROXY: '1', SMS_PROVIDER: 'http', SMS_API_URL: 'http://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', ...mtn, LEGAL_TEXTS_VALIDATED: 'true' };
    expect(() => validateEnv(prod)).toThrow('https://');
    expect(() => validateEnv({ ...prod, SMS_API_URL: 'https://sms.test/send' })).not.toThrow();
  });

  it('exige la validation des textes juridiques et l’acceptation des conditions en production', () => {
    const prod = { ...base, NODE_ENV: 'production', TRUST_PROXY: '1', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', ...mtn };
    expect(() => validateEnv(prod)).toThrow('validés par un avocat');
    expect(() => validateEnv({ ...prod, LEGAL_TEXTS_VALIDATED: 'true', LEGAL_ENFORCEMENT: 'false' })).toThrow('désactivée en production');
    expect(validateEnv({ ...prod, LEGAL_TEXTS_VALIDATED: 'true' }).LEGAL_ENFORCEMENT).toBe(true);
  });

  it('autorise explicitement des textes provisoires en préproduction, qui restent signalés comme tels', () => {
    const prod = { ...base, NODE_ENV: 'production', TRUST_PROXY: '1', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', ...mtn };
    const env = validateEnv({ ...prod, ALLOW_DRAFT_LEGAL_TEXTS: 'true' });
    expect(env.LEGAL_TEXTS_VALIDATED).toBe(false);
    expect(env.LEGAL_ENFORCEMENT).toBe(true);
  });

  it('interdit le fournisseur de paiement simulé en production et accepte « stub » ailleurs', () => {
    const prod = { ...base, NODE_ENV: 'production', TRUST_PROXY: '1', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', LEGAL_TEXTS_VALIDATED: 'true' };
    expect(validateEnv(base).PAYMENT_PROVIDER).toBe('stub');
    expect(() => validateEnv(prod)).toThrow('simulation');
    expect(() => validateEnv({ ...prod, PAYMENT_PROVIDER: 'stub' })).toThrow('interdit en production');
    expect(() => validateEnv({ ...prod, ...mtn })).not.toThrow();
    expect(() => validateEnv({ ...base, PAYMENT_PROVIDER: 'mtn' })).toThrow('PAYMENT_PROVIDER=mtn exige');
    expect(() => validateEnv({ ...prod, ...mtn, MTN_TARGET_ENVIRONMENT: 'sandbox' })).toThrow('environnement réel');
    expect(() => validateEnv({ ...prod, ...mtn, MTN_BASE_URL: 'http://mtn.example' })).toThrow('https');
    expect(() => validateEnv({ ...prod, ...mtn, MTN_CURRENCY: 'EUR' })).toThrow('XOF');
    expect(() => validateEnv({ ...prod, ...mtn, PAYMENT_WEBHOOK_SECRET: 'court' })).toThrow();
    expect(validateEnv({ ...base, ...mtn, MTN_TARGET_ENVIRONMENT: 'sandbox', MTN_CURRENCY: 'EUR' }).PAYMENT_PROVIDER).toBe('mtn');
    expect(() => validateEnv({ ...base, PAYMENT_PROVIDER: 'inconnu' })).toThrow();
  });

  it('n’exige pas l’acceptation en développement sauf demande explicite', () => {
    expect(validateEnv(base).LEGAL_ENFORCEMENT).toBe(false);
    expect(validateEnv({ ...base, LEGAL_ENFORCEMENT: 'true' }).LEGAL_ENFORCEMENT).toBe(true);
  });

  it('refuse les identifiants S3 par défaut en production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production', TRUST_PROXY: '1', SMS_PROVIDER: 'console' })).toThrow();
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow('S3 par défaut');
  });

  it('exige une clé Google avec MAPS_PROVIDER=google et interdit le stub en production', () => {
    expect(() => validateEnv({ ...base, MAPS_PROVIDER: 'google' })).toThrow('GOOGLE_MAPS_API_KEY');
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow('stub');
  });

  it('exige le compte de service FCM et interdit le push console en production', () => {
    expect(() => validateEnv({ ...base, PUSH_PROVIDER: 'fcm' })).toThrow('FCM_SERVICE_ACCOUNT_JSON');
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow('push');
  });

  it('accepte Expo comme fournisseur push en production', () => {
    const prod = { ...base, NODE_ENV: 'production', TRUST_PROXY: '1', SMS_PROVIDER: 'console', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g' };
    const messageOf = (cfg: Record<string, unknown>) => {
      try {
        validateEnv(cfg);
        return '';
      } catch (e) {
        return (e as Error).message;
      }
    };
    // Expo n'est pas refusé en production (seul le SMS simulé de ce jeu de test l'est) ; le push console, si.
    expect(messageOf({ ...prod, PUSH_PROVIDER: 'expo' })).not.toContain('push');
    expect(messageOf({ ...prod, PUSH_PROVIDER: 'console' })).toContain('push');
  });

  it('JOBS_ENABLED est actif par défaut et se désactive explicitement', () => {
    expect(validateEnv(base).JOBS_ENABLED).toBe(true);
    expect(validateEnv({ ...base, JOBS_ENABLED: 'false' }).JOBS_ENABLED).toBe(false);
  });

  it('refuse un secret JWT trop court', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'court' })).toThrow('Configuration invalide');
  });
});

describe('TRUST_PROXY', () => {
  const base = { DATABASE_URL: 'x', REDIS_URL: 'x', JWT_ACCESS_SECRET: 'a'.repeat(32), JWT_REFRESH_SECRET: 'b'.repeat(32) };
  it('accepte un entier >= 0 ou une valeur vide hors production', () => {
    expect(validateEnv({ ...base, TRUST_PROXY: '1' }).TRUST_PROXY).toBe(1);
    expect(validateEnv({ ...base, TRUST_PROXY: '' }).TRUST_PROXY).toBeUndefined();
  });
  it.each(['-1', '1.5', 'abc'])('refuse %s', (v) => {
    expect(() => validateEnv({ ...base, TRUST_PROXY: v })).toThrow();
  });
  it('est requis en production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow('TRUST_PROXY');
  });
});

