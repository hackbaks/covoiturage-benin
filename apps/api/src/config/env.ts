import { z } from 'zod';

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  /** Nombre de proxys de confiance devant l'API (lecture de la vraie IP cliente). Obligatoire en production. */
  TRUST_PROXY: z.preprocess((v) => (v === '' || v === undefined ? undefined : v), z.coerce.number().int().min(0).optional()),
  DATABASE_URL: z.string().min(1),
  REDIS_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_TTL: z.string().default('15m'),
  REFRESH_TTL_DAYS: z.coerce.number().default(30),
  OTP_TTL_SECONDS: z.coerce.number().default(300),
  OTP_MAX_ATTEMPTS: z.coerce.number().default(5),
  OTP_MAX_REQUESTS_PER_HOUR: z.coerce.number().default(5),
  /** Délai minimal (secondes) entre deux demandes de code pour un même numéro. */
  OTP_MIN_INTERVAL_SECONDS: z.coerce.number().min(0).default(60),
  /** Plafond de demandes de code par adresse IP et par heure. */
  OTP_MAX_REQUESTS_PER_IP_PER_HOUR: z.coerce.number().min(1).default(20),
  /** Plafond global de demandes de code par 24 h (maîtrise du coût SMS et de l'abus). */
  OTP_MAX_REQUESTS_PER_DAY: z.coerce.number().min(1).default(5000),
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
  /** Canal e-mail des notifications. Seul « console » (journalisation, rien n'est expédié) existe : le prestataire reste à choisir (docs/NOTIFICATIONS.md). */
  EMAIL_PROVIDER: z.enum(['console']).default('console'),
  EMAIL_FROM: z.string().optional(),
  /** Désactive les tâches périodiques (tests, scripts d'administration). */
  JOBS_ENABLED: z.preprocess((v) => !(v === false || v === 'false' || v === '0'), z.boolean()).default(true),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  /** Connecteur de paiement Mobile Money. « stub » (simulation) est interdit en production ; les connecteurs réels restent à écrire (docs/PAIEMENTS.md). */
  PAYMENT_PROVIDER: z.enum(['stub', 'mtn', 'moov', 'orange']).default('stub'),
  /** Secret des webhooks de paiement (jeton de rappel et signatures) : 32 caractères au moins, jamais dans le dépôt. */
  PAYMENT_WEBHOOK_SECRET: z.string().min(32).optional(),
  /** Authentification récente (minutes) exigée pour enregistrer ou vérifier le numéro de reversement. */
  PAYOUT_ACCOUNT_REAUTH_MINUTES: z.coerce.number().min(1).max(1440).default(15),
  /** Délai de carence (heures) pendant lequel les reversements restent retenus après le remplacement d'un numéro vérifié. */
  PAYOUT_ACCOUNT_HOLD_HOURS: z.coerce.number().min(0).max(720).default(48),
  /** Attente maximale (ms) de la validation du client sur son téléphone avant de répondre « en attente ». */
  PAYMENT_CHARGE_WAIT_MS: z.coerce.number().min(0).max(120_000).default(45_000),
  /** MTN MoMo : `https://sandbox.momodeveloper.mtn.com` (bac à sable) ou URL de production fournie par MTN. */
  MTN_BASE_URL: z.string().url().optional(),
  /** `sandbox` ou identifiant d'environnement de production (ex. mtnbenin) fourni par MTN. */
  MTN_TARGET_ENVIRONMENT: z.string().optional(),
  /** `XOF` en production ; le bac à sable MTN n'accepte que `EUR`. */
  MTN_CURRENCY: z.string().length(3).default('XOF'),
  MTN_COLLECTION_SUBSCRIPTION_KEY: z.string().optional(),
  MTN_COLLECTION_API_USER: z.string().optional(),
  MTN_COLLECTION_API_KEY: z.string().optional(),
  MTN_DISBURSEMENT_SUBSCRIPTION_KEY: z.string().optional(),
  MTN_DISBURSEMENT_API_USER: z.string().optional(),
  MTN_DISBURSEMENT_API_KEY: z.string().optional(),
  /** Exige l'acceptation des conditions (et de la charte pour les conducteurs). Par défaut : actif en production seulement. */
  LEGAL_ENFORCEMENT: z.preprocess((v) => (v === undefined || v === '' ? undefined : v === true || v === 'true' || v === '1'), z.boolean().optional()),
  /** À passer à « true » uniquement quand l'avocat a validé les textes embarqués (docs/gestion). Requis en production. */
  LEGAL_TEXTS_VALIDATED: z.preprocess((v) => v === true || v === 'true' || v === '1', z.boolean()).default(false),
  /** Préproduction uniquement : autorise le démarrage en mode production avec des textes encore provisoires (la bannière « provisoire » reste affichée). */
  ALLOW_DRAFT_LEGAL_TEXTS: z.preprocess((v) => v === true || v === 'true' || v === '1', z.boolean()).default(false),
}).refine((e) => !(e.NODE_ENV === 'production' && (e.S3_ACCESS_KEY === 'minioadmin' || e.S3_SECRET_KEY === 'minioadmin')), {
  path: ['S3_SECRET_KEY'],
  message: 'Les identifiants S3 par défaut sont interdits en production',
}).refine((e) => e.MAPS_PROVIDER !== 'google' || !!e.GOOGLE_MAPS_API_KEY, {
  path: ['GOOGLE_MAPS_API_KEY'],
  message: 'GOOGLE_MAPS_API_KEY est requis avec MAPS_PROVIDER=google',
}).refine((e) => e.SMS_PROVIDER !== 'http' || (!!e.SMS_API_URL && !!e.SMS_API_KEY), {
  path: ['SMS_API_URL'],
  message: 'SMS_API_URL et SMS_API_KEY sont requis avec SMS_PROVIDER=http',
}).refine((e) => !(e.NODE_ENV === 'production' && e.SMS_PROVIDER === 'http' && !e.SMS_API_URL?.startsWith('https://')), {
  path: ['SMS_API_URL'],
  message: 'SMS_API_URL doit utiliser https:// en production (le jeton et les codes y transitent)',
}).refine((e) => e.PUSH_PROVIDER !== 'fcm' || !!e.FCM_SERVICE_ACCOUNT_JSON, {
  path: ['FCM_SERVICE_ACCOUNT_JSON'],
  message: 'FCM_SERVICE_ACCOUNT_JSON est requis avec PUSH_PROVIDER=fcm',
}).refine((e) => !(e.NODE_ENV === 'production' && e.PUSH_PROVIDER === 'console'), {
  path: ['PUSH_PROVIDER'],
  message: 'Le fournisseur push "console" est interdit en production',
}).refine((e) => !(e.NODE_ENV === 'production' && e.MAPS_PROVIDER === 'stub'), {
  path: ['MAPS_PROVIDER'],
  message: 'Le fournisseur cartographique "stub" est interdit en production',
}).refine(
  (e) => e.PAYMENT_PROVIDER !== 'mtn' || (!!e.MTN_BASE_URL && !!e.MTN_TARGET_ENVIRONMENT && !!e.PAYMENT_WEBHOOK_SECRET
    && !!e.MTN_COLLECTION_SUBSCRIPTION_KEY && !!e.MTN_COLLECTION_API_USER && !!e.MTN_COLLECTION_API_KEY
    && !!e.MTN_DISBURSEMENT_SUBSCRIPTION_KEY && !!e.MTN_DISBURSEMENT_API_USER && !!e.MTN_DISBURSEMENT_API_KEY),
  { path: ['MTN_BASE_URL'], message: 'PAYMENT_PROVIDER=mtn exige MTN_BASE_URL, MTN_TARGET_ENVIRONMENT, PAYMENT_WEBHOOK_SECRET et les trois identifiants Collection et Disbursement (docs/PAIEMENTS.md)' },
).refine((e) => !(e.NODE_ENV === 'production' && e.PAYMENT_PROVIDER === 'mtn' && (e.MTN_TARGET_ENVIRONMENT === 'sandbox' || !e.MTN_BASE_URL?.startsWith('https://') || e.MTN_CURRENCY !== 'XOF')), {
  path: ['MTN_TARGET_ENVIRONMENT'],
  message: 'En production, MTN doit utiliser un environnement réel (pas « sandbox »), une URL https et la devise XOF',
}).refine((e) => !(e.NODE_ENV === 'production' && e.PAYMENT_PROVIDER === 'stub'), {
  path: ['PAYMENT_PROVIDER'],
  message: 'Le fournisseur de paiement "stub" (simulation) est interdit en production',
}).refine((e) => !(e.NODE_ENV === 'production' && e.LEGAL_ENFORCEMENT === false), {
  path: ['LEGAL_ENFORCEMENT'],
  message: "L'acceptation des conditions ne peut pas être désactivée en production",
}).refine((e) => !(e.NODE_ENV === 'production' && !e.LEGAL_TEXTS_VALIDATED && !e.ALLOW_DRAFT_LEGAL_TEXTS), {
  path: ['LEGAL_TEXTS_VALIDATED'],
  message: 'Les textes juridiques doivent être validés par un avocat (LEGAL_TEXTS_VALIDATED=true) avant la production ; en préproduction seulement : ALLOW_DRAFT_LEGAL_TEXTS=true',
}).refine((e) => !(e.NODE_ENV === 'production' && e.SMS_PROVIDER === 'console'), {
  path: ['SMS_PROVIDER'],
  message: 'Le fournisseur SMS "console" est interdit en production',
}).refine((e) => !(e.NODE_ENV === 'production' && e.TRUST_PROXY === undefined), {
  path: ['TRUST_PROXY'],
  message: "TRUST_PROXY (nombre de proxys de confiance, entier ≥ 0) est requis en production : sans lui, la limitation de débit voit l'adresse du proxy",
});

export type Env = z.infer<typeof schema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const parsed = schema.safeParse(config);
  if (!parsed.success) {
    const details = parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
    throw new Error(`Configuration invalide : ${details}`);
  }
  // Par défaut, l'acceptation des conditions est exigée en production uniquement.
  return { ...parsed.data, LEGAL_ENFORCEMENT: parsed.data.LEGAL_ENFORCEMENT ?? parsed.data.NODE_ENV === 'production' };
}
