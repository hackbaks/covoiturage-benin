import { validateEnv } from './env';

const base = {
  DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  JWT_REFRESH_SECRET: 'b'.repeat(32),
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
    const prod = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g' };
    expect(() => validateEnv(prod)).not.toThrow();
  });

  it('refuse les identifiants S3 par défaut en production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production', SMS_PROVIDER: 'console' })).toThrow();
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
    const prod = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'console', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g' };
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
