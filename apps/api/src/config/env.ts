import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TTL_DAYS: z.coerce.number().default(30),
  OTP_TTL_SECONDS: z.coerce.number().default(300),
  OTP_MAX_ATTEMPTS: z.coerce.number().default(5),
  OTP_MAX_REQUESTS_PER_HOUR: z.coerce.number().default(5),
  S3_ENDPOINT: z.string().optional(),
  S3_REGION: z.string().default('us-east-1'),
  S3_BUCKET: z.string().default('covoiturage-documents'),
  S3_ACCESS_KEY: z.string().default('minioadmin'),
  S3_SECRET_KEY: z.string().default('minioadmin'),
  S3_FORCE_PATH_STYLE: z.preprocess((v) => v === true || v === 'true', z.boolean()).default(false),
  DOCUMENT_EXPIRY_WARNING_DAYS: z.coerce.number().default(30),
  /** Durée maximale d'une session d'administration avant nouvelle authentification par OTP. */
  ADMIN_SESSION_MAX_HOURS: z.coerce.number().min(1).max(72).default(12),
  /** Adresse publique de l'API (liens de partage de trajet). */
  PUBLIC_BASE_URL: z.string().url().default('http://localhost:3000'),
  SMS_PROVIDER: z.enum(['console', 'http']).default('console'),
  /** Agrégateur SMS (SMS_PROVIDER=http) : URL d'envoi, jeton et nom d'expéditeur. */
  SMS_API_URL: z.string().url().optional(),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER: z.string().max(11).default('Covoiturage'),
  MAPS_PROVIDER: z.enum(['stub', 'google']).default('stub'),
  PUSH_PROVIDER: z.enum(['console', 'fcm', 'expo']).default('console'),
  /** Jeton d'accès Expo (sécurité renforcée des notifications), facultatif. */
  EXPO_ACCESS_TOKEN: z.string().optional(),
  FCM_SERVICE_ACCOUNT_JSON: z.string().optional(),
  /** Désactive les tâches périodiques (tests, scripts d'administration). */
  JOBS_ENABLED: z.preprocess((v) => !(v === false || v === 'false' || v === '0'), z.boolean()).default(true),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
}).refine((e) => !(e.NODE_ENV === 'production' && (e.S3_ACCESS_KEY === 'minioadmin' || e.S3_SECRET_KEY === 'minioadmin')), {
  path: ['S3_SECRET_KEY'],
  message: 'Les identifiants S3 par défaut sont interdits en production',
}).refine((e) => e.MAPS_PROVIDER !== 'google' || !!e.GOOGLE_MAPS_API_KEY, {
  path: ['GOOGLE_MAPS_API_KEY'],
  message: 'GOOGLE_MAPS_API_KEY est requis avec MAPS_PROVIDER=google',
}).refine((e) => e.SMS_PROVIDER !== 'http' || (!!e.SMS_API_URL && !!e.SMS_API_KEY), {
  path: ['SMS_API_URL'],
  message: 'SMS_API_URL et SMS_API_KEY sont requis avec SMS_PROVIDER=http',
}).refine((e) => e.PUSH_PROVIDER !== 'fcm' || !!e.FCM_SERVICE_ACCOUNT_JSON, {
  path: ['FCM_SERVICE_ACCOUNT_JSON'],
  message: 'FCM_SERVICE_ACCOUNT_JSON est requis avec PUSH_PROVIDER=fcm',
}).refine((e) => !(e.NODE_ENV === 'production' && e.PUSH_PROVIDER === 'console'), {
  path: ['PUSH_PROVIDER'],
  message: 'Le fournisseur push "console" est interdit en production',
}).refine((e) => !(e.NODE_ENV === 'production' && e.MAPS_PROVIDER === 'stub'), {
  path: ['MAPS_PROVIDER'],
  message: 'Le fournisseur cartographique "stub" est interdit en production',
}).refine((e) => !(e.NODE_ENV === 'production' && e.SMS_PROVIDER === 'console'), {
  path: ['SMS_PROVIDER'],
  message: 'Le fournisseur SMS "console" est interdit en production',
});

export type Env = z.infer<typeof schema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = schema.safeParse(config);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuration invalide : ${details}`);
  }
  return parsed.data;
}
