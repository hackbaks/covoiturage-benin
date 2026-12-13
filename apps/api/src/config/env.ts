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
  SMS_PROVIDER: z.enum(['console', 'http', 'twilio']).default('console'),
  /** Twilio (SMS_PROVIDER=twilio) : SID du compte (AC…), jeton d'authentification, et un expéditeur : service de messagerie (MG…) OU numéro / identifiant alphanumérique. */
  TWILIO_ACCOUNT_SID: z.string().regex(/^AC[0-9a-fA-F]{32}$/, 'doit commencer par AC suivi de 32 caractères hexadécimaux').optional(),
  TWILIO_AUTH_TOKEN: z.string().min(16).optional(),
  TWILIO_MESSAGING_SERVICE_SID: z.string().regex(/^MG[0-9a-fA-F]{32}$/, 'doit commencer par MG suivi de 32 caractères hexadécimaux').optional(),
  TWILIO_FROM: z.string().min(1).max(16).optional(),
  /** Agrégateur SMS (SMS_PROVIDER=http) : URL d'envoi, jeton et nom d'expéditeur. */
  SMS_API_URL: z.string().url().optional(),
  SMS_API_KEY: z.string().optional(),
  SMS_SENDER: z.string().max(11).default('Covoiturage'),
  /** Alertes d'erreurs 5xx : adresse d'un webhook (Slack, Discord, Mattermost…). Vide = désactivé. https obligatoire. */
  ALERT_WEBHOOK_URL: z.string().url().startsWith('https://', 'ALERT_WEBHOOK_URL doit commencer par https://').optional().or(z.literal('').transform(() => undefined)),
  /** Boîte de l'exploitant qui reçoit les messages du formulaire de contact du site. Vide = formulaire indisponible (503). */
  CONTACT_EMAIL: z.string().email().optional().or(z.literal('').transform(() => undefined)),
  MAPS_PROVIDER: z.enum(['stub', 'google']).default('stub'),
  PUSH_PROVIDER: z.enum(['console', 'fcm', 'expo']).default('console'),
  /** Jeton d'accès Expo (sécurité renforcée des notifications), facultatif. */
  EXPO_ACCESS_TOKEN: z.string().optional(),
  FCM_SERVICE_ACCOUNT_JSON: z.string().optional(),
  /** Canal e-mail des notifications : « console » (journalisation, rien n'est expédié) ou « resend » (docs/NOTIFICATIONS.md). */
  EMAIL_PROVIDER: z.enum(['console', 'resend']).default('console'),
  /** Expéditeur, ex. « Covoiturage <no-reply@covoiturage.bj> ». Le domaine doit être vérifié chez Resend. */
  EMAIL_FROM: z.string().optional(),
  /** Clé d'API Resend (EMAIL_PROVIDER=resend). */
  RESEND_API_KEY: z.string().optional(),
  /** Désactive les tâches périodiques (tests, scripts d'administration). */
  JOBS_ENABLED: z.preprocess((v) => !(v === false || v === 'false' || v === '0'), z.boolean()).default(true),
  GOOGLE_MAPS_API_KEY: z.string().optional(),
  /** Connecteur de paiement Mobile Money : « fedapay » (docs/PAIEMENTS.md) ou « stub » (simulation, interdit en production). mtn, moov et orange ne sont pas écrits. */
  PAYMENT_PROVIDER: z.enum(['stub', 'fedapay', 'mtn', 'moov', 'orange']).default('stub'),
  /** FedaPay (PAYMENT_PROVIDER=fedapay) : clé secrète du compte, environnement, et secret du point de terminaison de webhook (« wh_… », différent entre test et réel). */
  FEDAPAY_SECRET_KEY: z.string().optional(),
  FEDAPAY_ENV: z.enum(['sandbox', 'live']).default('sandbox'),
  FEDAPAY_WEBHOOK_SECRET: z.string().optional(),
  /** Préproduction uniquement : autorise le fournisseur de paiement simulé en mode production (aucun argent réel ne circule). Ne jamais activer devant de vrais utilisateurs. */
  /**
   * Mode DÉMONSTRATION (serveur de démo, jamais la vraie production) : tout est en sandbox ou simulé. Il autorise, même avec NODE_ENV=production,
   * les fournisseurs simulés (paiement, cartes, push, SMS console), FedaPay en sandbox, les textes juridiques provisoires, et un code de
   * connexion fixe pour les comptes de démonstration. Refusé avec FedaPay « live » (argent réel). Les écrans affichent un bandeau « démonstration ».
   */
  DEMO_MODE: z.preprocess((v) => v === true || v === 'true' || v === '1', z.boolean()).default(false),
  /** Code de connexion fixe (6 chiffres) accepté pour les numéros de DEMO_OTP_PHONES, sans SMS. Exige DEMO_MODE. */
  DEMO_OTP_CODE: z.string().regex(/^\d{6}$/, 'DEMO_OTP_CODE doit contenir exactement 6 chiffres').optional().or(z.literal('').transform(() => undefined)),
  /** Numéros (E.164, séparés par des virgules) concernés par le code fixe, ou « * » pour tous. Par défaut : les trois comptes de seed:demo. */
  DEMO_OTP_PHONES: z.string().default('+22901000001,+22901000002,+22901000003'),
  ALLOW_SIMULATED_PAYMENTS: z.preprocess((v) => v === true || v === 'true' || v === '1', z.boolean()).default(false),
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
}).refine((e) => e.SMS_PROVIDER !== 'twilio' || (!!e.TWILIO_ACCOUNT_SID && !!e.TWILIO_AUTH_TOKEN), {
  path: ['TWILIO_ACCOUNT_SID'],
  message: 'TWILIO_ACCOUNT_SID et TWILIO_AUTH_TOKEN sont requis avec SMS_PROVIDER=twilio',
}).refine((e) => e.SMS_PROVIDER !== 'twilio' || !!e.TWILIO_MESSAGING_SERVICE_SID !== !!e.TWILIO_FROM, {
  path: ['TWILIO_FROM'],
  message: 'Avec SMS_PROVIDER=twilio, renseigner exactement un expéditeur : TWILIO_MESSAGING_SERVICE_SID ou TWILIO_FROM',
}).refine((e) => !(e.NODE_ENV === 'production' && e.SMS_PROVIDER === 'http' && !e.SMS_API_URL?.startsWith('https://')), {
  path: ['SMS_API_URL'],
  message: 'SMS_API_URL doit utiliser https:// en production (le jeton et les codes y transitent)',
}).refine((e) => e.PAYMENT_PROVIDER !== 'fedapay' || (!!e.FEDAPAY_SECRET_KEY && !!e.FEDAPAY_WEBHOOK_SECRET), {
  path: ['FEDAPAY_SECRET_KEY'],
  message: 'FEDAPAY_SECRET_KEY et FEDAPAY_WEBHOOK_SECRET sont requis avec PAYMENT_PROVIDER=fedapay',
}).refine((e) => !(e.NODE_ENV === 'production' && e.PAYMENT_PROVIDER === 'fedapay' && e.FEDAPAY_ENV === 'sandbox' && !e.ALLOW_SIMULATED_PAYMENTS && !e.DEMO_MODE), {
  path: ['FEDAPAY_ENV'],
  message: 'FedaPay en mode sandbox (aucun argent réel) est interdit en production ; en préproduction seulement : ALLOW_SIMULATED_PAYMENTS=true',
}).refine((e) => e.EMAIL_PROVIDER !== 'resend' || (!!e.RESEND_API_KEY && !!e.EMAIL_FROM), {
  path: ['RESEND_API_KEY'],
  message: 'RESEND_API_KEY et EMAIL_FROM sont requis avec EMAIL_PROVIDER=resend',
}).refine((e) => e.PUSH_PROVIDER !== 'fcm' || !!e.FCM_SERVICE_ACCOUNT_JSON, {
  path: ['FCM_SERVICE_ACCOUNT_JSON'],
  message: 'FCM_SERVICE_ACCOUNT_JSON est requis avec PUSH_PROVIDER=fcm',
}).refine((e) => !(e.NODE_ENV === 'production' && e.PUSH_PROVIDER === 'console' && !e.DEMO_MODE), {
  path: ['PUSH_PROVIDER'],
  message: 'Le fournisseur push "console" est interdit en production',
}).refine((e) => !(e.NODE_ENV === 'production' && e.MAPS_PROVIDER === 'stub' && !e.DEMO_MODE), {
  path: ['MAPS_PROVIDER'],
  message: 'Le fournisseur cartographique "stub" est interdit en production',
}).refine((e) => !(e.NODE_ENV === 'production' && e.PAYMENT_PROVIDER === 'stub' && !e.ALLOW_SIMULATED_PAYMENTS && !e.DEMO_MODE), {
  path: ['PAYMENT_PROVIDER'],
  message: 'Le fournisseur de paiement "stub" (simulation) est interdit en production ; en préproduction seulement : ALLOW_SIMULATED_PAYMENTS=true',
}).refine((e) => !(e.NODE_ENV === 'production' && e.LEGAL_ENFORCEMENT === false), {
  path: ['LEGAL_ENFORCEMENT'],
  message: "L'acceptation des conditions ne peut pas être désactivée en production",
}).refine((e) => !(e.NODE_ENV === 'production' && !e.LEGAL_TEXTS_VALIDATED && !e.ALLOW_DRAFT_LEGAL_TEXTS && !e.DEMO_MODE), {
  path: ['LEGAL_TEXTS_VALIDATED'],
  message: 'Les textes juridiques doivent être validés par un avocat (LEGAL_TEXTS_VALIDATED=true) avant la production ; en préproduction seulement : ALLOW_DRAFT_LEGAL_TEXTS=true',
}).refine((e) => !(e.DEMO_MODE && e.PAYMENT_PROVIDER === 'fedapay' && e.FEDAPAY_ENV === 'live'), {
  path: ['DEMO_MODE'],
  message: 'DEMO_MODE est interdit avec FedaPay en mode « live » (argent réel) : un serveur de démonstration ne doit jamais manipuler de vrais paiements',
}).refine((e) => !e.DEMO_OTP_CODE || e.DEMO_MODE, {
  path: ['DEMO_OTP_CODE'],
  message: 'DEMO_OTP_CODE (code de connexion fixe) exige DEMO_MODE=true',
}).refine((e) => !(e.NODE_ENV === 'production' && e.SMS_PROVIDER === 'console' && !e.DEMO_MODE), {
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
  // Par défaut, l'acceptation des conditions est exigée en production uniquement.
  // Le mode démonstration implique les deux drapeaux de préproduction (les autres parties du code ne lisent que ceux-ci).
  const demo = parsed.data.DEMO_MODE;
  return { ...parsed.data, ...(demo ? { ALLOW_SIMULATED_PAYMENTS: true, ALLOW_DRAFT_LEGAL_TEXTS: true } : {}), LEGAL_ENFORCEMENT: parsed.data.LEGAL_ENFORCEMENT ?? parsed.data.NODE_ENV === 'production' };
}
