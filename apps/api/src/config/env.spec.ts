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

  it('refuse les identifiants S3 par défaut en production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production', SMS_PROVIDER: 'console' })).toThrow();
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow('S3 par défaut');
  });

  it('exige une clé Google avec MAPS_PROVIDER=google et interdit le stub en production', () => {
    expect(() => validateEnv({ ...base, MAPS_PROVIDER: 'google' })).toThrow('GOOGLE_MAPS_API_KEY');
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow('stub');
  });

  it('refuse un secret JWT trop court', () => {
    expect(() => validateEnv({ ...base, JWT_ACCESS_SECRET: 'court' })).toThrow('Configuration invalide');
  });
});
