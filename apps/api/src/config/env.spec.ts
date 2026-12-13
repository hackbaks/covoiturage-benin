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

  it('FedaPay : exige la clé secrète et le secret de webhook, et refuse le sandbox en production', () => {
    const prod = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', LEGAL_TEXTS_VALIDATED: 'true', PAYMENT_PROVIDER: 'fedapay' };
    const keys = { FEDAPAY_SECRET_KEY: 'sk_x', FEDAPAY_WEBHOOK_SECRET: 'wh_x' };
    expect(() => validateEnv({ ...base, PAYMENT_PROVIDER: 'fedapay' })).toThrow('FEDAPAY_SECRET_KEY');
    expect(() => validateEnv({ ...base, PAYMENT_PROVIDER: 'fedapay', FEDAPAY_SECRET_KEY: 'sk_x' })).toThrow('FEDAPAY_WEBHOOK_SECRET');
    expect(validateEnv({ ...base, PAYMENT_PROVIDER: 'fedapay', ...keys }).FEDAPAY_ENV).toBe('sandbox');
    expect(() => validateEnv({ ...prod, ...keys })).toThrow('sandbox');
    expect(() => validateEnv({ ...prod, ...keys, FEDAPAY_ENV: 'live' })).not.toThrow();
    expect(() => validateEnv({ ...prod, ...keys, FEDAPAY_ENV: 'sandbox', ALLOW_SIMULATED_PAYMENTS: 'true' })).not.toThrow(); // préproduction
    expect(() => validateEnv({ ...base, PAYMENT_PROVIDER: 'fedapay', ...keys, FEDAPAY_ENV: 'bac-a-sable' })).toThrow();
  });

  it('exige la clé et l’expéditeur avec EMAIL_PROVIDER=resend', () => {
    expect(validateEnv(base).EMAIL_PROVIDER).toBe('console');
    expect(() => validateEnv({ ...base, EMAIL_PROVIDER: 'resend' })).toThrow('RESEND_API_KEY');
    expect(() => validateEnv({ ...base, EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_x' })).toThrow('EMAIL_FROM');
    expect(() => validateEnv({ ...base, EMAIL_PROVIDER: 'resend', RESEND_API_KEY: 're_x', EMAIL_FROM: 'Covoiturage <no-reply@covoiturage.bj>' })).not.toThrow();
    expect(() => validateEnv({ ...base, EMAIL_PROVIDER: 'inconnu' })).toThrow();
  });

  it('refuse le fournisseur SMS console en production', () => {
    expect(() => validateEnv({ ...base, NODE_ENV: 'production' })).toThrow('interdit en production');
  });

  it('exige URL et jeton avec SMS_PROVIDER=http, et est accepté en production', () => {
    expect(() => validateEnv({ ...base, SMS_PROVIDER: 'http' })).toThrow('SMS_API_URL');
    const prod = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', PAYMENT_PROVIDER: 'mtn', LEGAL_TEXTS_VALIDATED: 'true' };
    expect(() => validateEnv(prod)).not.toThrow();
  });

  describe('mode démonstration (DEMO_MODE)', () => {
    const sid = 'AC' + 'a'.repeat(32);
    // Tout en sandbox / simulé, en NODE_ENV=production : refusé sans DEMO_MODE, accepté avec.
    const sandbox = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: 't'.repeat(32), TWILIO_FROM: '+15005550006', PUSH_PROVIDER: 'console', MAPS_PROVIDER: 'stub', PAYMENT_PROVIDER: 'fedapay', FEDAPAY_ENV: 'sandbox', FEDAPAY_SECRET_KEY: 'sk_sandbox_x', FEDAPAY_WEBHOOK_SECRET: 'wh_sandbox_x', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', LEGAL_TEXTS_VALIDATED: 'false' };
    it('sans DEMO_MODE, une configuration toute en sandbox est refusée en production', () => {
      expect(() => validateEnv(sandbox)).toThrow();
    });
    it('avec DEMO_MODE, elle est acceptée et les drapeaux de préproduction sont impliqués', () => {
      const env = validateEnv({ ...sandbox, DEMO_MODE: 'true', DEMO_OTP_CODE: '123456' });
      expect(env.DEMO_MODE).toBe(true);
      expect(env.ALLOW_SIMULATED_PAYMENTS).toBe(true);
      expect(env.ALLOW_DRAFT_LEGAL_TEXTS).toBe(true);
      expect(env.LEGAL_ENFORCEMENT).toBe(true); // l'acceptation des conditions reste exigée : le parcours complet est testé
    });
    it('DEMO_MODE est refusé avec FedaPay « live » (argent réel)', () => {
      expect(() => validateEnv({ ...sandbox, DEMO_MODE: 'true', FEDAPAY_ENV: 'live' })).toThrow('argent réel');
    });
    it('le code fixe exige DEMO_MODE et 6 chiffres', () => {
      expect(() => validateEnv({ ...base, DEMO_OTP_CODE: '123456' })).toThrow('DEMO_MODE');
      expect(() => validateEnv({ ...sandbox, DEMO_MODE: 'true', DEMO_OTP_CODE: '12ab' })).toThrow('6 chiffres');
    });
  });

  it('SMS_PROVIDER=twilio : exige SID, jeton et exactement un expéditeur, et valide le format des identifiants', () => {
    const sid = 'AC' + 'a'.repeat(32);
    const ok = { ...base, SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: 't'.repeat(32), TWILIO_FROM: '+15005550006' };
    expect(() => validateEnv(ok)).not.toThrow();
    expect(() => validateEnv({ ...ok, TWILIO_FROM: undefined, TWILIO_MESSAGING_SERVICE_SID: 'MG' + 'b'.repeat(32) })).not.toThrow();
    expect(() => validateEnv({ ...base, SMS_PROVIDER: 'twilio' })).toThrow('TWILIO_ACCOUNT_SID');
    expect(() => validateEnv({ ...ok, TWILIO_AUTH_TOKEN: undefined })).toThrow('TWILIO_ACCOUNT_SID');
    expect(() => validateEnv({ ...ok, TWILIO_FROM: undefined })).toThrow('exactement un expéditeur');
    expect(() => validateEnv({ ...ok, TWILIO_MESSAGING_SERVICE_SID: 'MG' + 'b'.repeat(32) })).toThrow('exactement un expéditeur');
    expect(() => validateEnv({ ...ok, TWILIO_ACCOUNT_SID: 'XX123' })).toThrow('AC');
  });

  it('twilio est accepté en production sans SMS_API_URL', () => {
    const sid = 'AC' + 'a'.repeat(32);
    const prod = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: 't'.repeat(32), TWILIO_FROM: 'Covoiturage', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', PAYMENT_PROVIDER: 'mtn', LEGAL_TEXTS_VALIDATED: 'true' };
    expect(() => validateEnv(prod)).not.toThrow();
  });

  it('refuse un point d’accès SMS en clair (http) en production', () => {
    const prod = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'http', SMS_API_URL: 'http://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', PAYMENT_PROVIDER: 'mtn', LEGAL_TEXTS_VALIDATED: 'true' };
    expect(() => validateEnv(prod)).toThrow('https://');
    expect(() => validateEnv({ ...prod, SMS_API_URL: 'https://sms.test/send' })).not.toThrow();
  });

  it('exige la validation des textes juridiques et l’acceptation des conditions en production', () => {
    const prod = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', PAYMENT_PROVIDER: 'mtn' };
    expect(() => validateEnv(prod)).toThrow('validés par un avocat');
    expect(() => validateEnv({ ...prod, LEGAL_TEXTS_VALIDATED: 'true', LEGAL_ENFORCEMENT: 'false' })).toThrow('désactivée en production');
    expect(validateEnv({ ...prod, LEGAL_TEXTS_VALIDATED: 'true' }).LEGAL_ENFORCEMENT).toBe(true);
  });

  it('autorise explicitement des textes provisoires en préproduction, qui restent signalés comme tels', () => {
    const prod = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', PAYMENT_PROVIDER: 'mtn' };
    const env = validateEnv({ ...prod, ALLOW_DRAFT_LEGAL_TEXTS: 'true' });
    expect(env.LEGAL_TEXTS_VALIDATED).toBe(false);
    expect(env.LEGAL_ENFORCEMENT).toBe(true);
  });

  it('interdit le fournisseur de paiement simulé en production et accepte « stub » ailleurs', () => {
    const prod = { ...base, NODE_ENV: 'production', SMS_PROVIDER: 'http', SMS_API_URL: 'https://sms.test/send', SMS_API_KEY: 'k', PUSH_PROVIDER: 'expo', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', MAPS_PROVIDER: 'google', GOOGLE_MAPS_API_KEY: 'g', LEGAL_TEXTS_VALIDATED: 'true' };
    expect(validateEnv(base).PAYMENT_PROVIDER).toBe('stub');
    expect(() => validateEnv(prod)).toThrow('simulation');
    expect(() => validateEnv({ ...prod, PAYMENT_PROVIDER: 'stub' })).toThrow('interdit en production');
    // Préproduction : le paiement simulé n'est toléré que sur demande explicite.
    expect(() => validateEnv({ ...prod, PAYMENT_PROVIDER: 'stub', ALLOW_SIMULATED_PAYMENTS: 'true' })).not.toThrow();
    expect(() => validateEnv({ ...prod, PAYMENT_PROVIDER: 'stub', ALLOW_SIMULATED_PAYMENTS: 'false' })).toThrow('ALLOW_SIMULATED_PAYMENTS');
    expect(validateEnv(base).ALLOW_SIMULATED_PAYMENTS).toBe(false);
    expect(() => validateEnv({ ...prod, PAYMENT_PROVIDER: 'mtn' })).not.toThrow();
    expect(() => validateEnv({ ...base, PAYMENT_PROVIDER: 'inconnu' })).toThrow();
  });

  it('n’exige pas l’acceptation en développement sauf demande explicite', () => {
    expect(validateEnv(base).LEGAL_ENFORCEMENT).toBe(false);
    expect(validateEnv({ ...base, LEGAL_ENFORCEMENT: 'true' }).LEGAL_ENFORCEMENT).toBe(true);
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
