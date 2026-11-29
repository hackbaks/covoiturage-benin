#!/usr/bin/env node
/**
 * Préparation au lancement : dit, sans rien modifier, ce qu'il reste à fournir avant de déployer.
 *   node scripts/launch-check.mjs [--env chemin/vers/prod.env] [--strict]
 *   1. Champs « [ … ] » restant dans les textes juridiques et les pages d'information (à compléter avec l'avocat).
 *   2. Variables d'environnement vides ou d'exemple, selon les fournisseurs choisis (Twilio, FedaPay, Resend, cartes, stockage…).
 *   3. Rappel des validations qui ne sont pas du code.
 * Code de sortie 0 (information) ; avec --strict, 1 s'il reste quelque chose.
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Textes affichés aux utilisateurs : tout `[ … ]` écrit dans une chaîne est un champ à compléter. */
export const TEXT_FILES = ['apps/api/src/legal/legal.constants.ts', 'apps/web/src/data/legal-site.ts'];

export function findPlaceholders(source) {
  const out = [];
  source.split('\n').forEach((line, i) => {
    if (!/^\s*[`'"]/.test(line)) return;
    for (const m of line.matchAll(/\[(?!['"`\s])[^\]\n[]{3,}\]/g)) out.push({ line: i + 1, text: m[0] });
  });
  return out;
}

export function parseEnv(text) {
  const env = {};
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const i = line.indexOf('=');
    if (i > 0) env[line.slice(0, i).trim()] = line.slice(i + 1).trim().replace(/^["']|["']$/g, '');
  }
  return env;
}

const EXAMPLE = /exemple|example|change.?me|xxx/i;

/** Variables à fournir d'après les fournisseurs choisis dans le fichier d'environnement. */
export function missingEnv(env) {
  const need = ['API_DOMAIN', 'ADMIN_DOMAIN', 'WEB_DOMAIN', 'POSTGRES_PASSWORD', 'PUBLIC_BASE_URL', 'CORS_ORIGINS', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'S3_ENDPOINT', 'S3_BUCKET', 'S3_ACCESS_KEY', 'S3_SECRET_KEY', 'GOOGLE_MAPS_API_KEY', 'CONTACT_EMAIL'];
  const sms = env.SMS_PROVIDER ?? 'console';
  if (sms === 'twilio') need.push('TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN');
  else if (sms === 'http') need.push('SMS_API_URL', 'SMS_API_KEY');
  const out = [];
  if (!['twilio', 'http'].includes(sms)) out.push({ key: 'SMS_PROVIDER', why: `vaut « ${sms} » : « twilio » ou « http » requis en production` });
  if (sms === 'twilio' && !env.TWILIO_MESSAGING_SERVICE_SID && !env.TWILIO_FROM) out.push({ key: 'TWILIO_MESSAGING_SERVICE_SID / TWILIO_FROM', why: 'un expéditeur est requis' });
  const pay = env.PAYMENT_PROVIDER ?? 'stub';
  if (pay === 'fedapay') need.push('FEDAPAY_SECRET_KEY', 'FEDAPAY_WEBHOOK_SECRET');
  else out.push({ key: 'PAYMENT_PROVIDER', why: `vaut « ${pay} » : « fedapay » pour de vrais paiements` });
  if (env.EMAIL_PROVIDER === 'resend') need.push('RESEND_API_KEY', 'EMAIL_FROM');
  for (const k of need) if (!env[k]) out.push({ key: k, why: 'vide' });
  for (const k of ['API_DOMAIN', 'ADMIN_DOMAIN', 'WEB_DOMAIN', 'PUBLIC_BASE_URL', 'CORS_ORIGINS']) if (env[k] && EXAMPLE.test(env[k])) out.push({ key: k, why: `valeur d'exemple « ${env[k]} »` });
  if (env.LEGAL_TEXTS_VALIDATED !== 'true') out.push({ key: 'LEGAL_TEXTS_VALIDATED', why: 'à passer à « true » une fois les textes validés par un avocat' });
  return out;
}

function main() {
  const args = process.argv.slice(2);
  const strict = args.includes('--strict');
  const envArg = args.indexOf('--env') >= 0 ? args[args.indexOf('--env') + 1] : null;
  let outstanding = 0;
  const say = (s = '') => process.stdout.write(s + '\n');

  say('PRÉPARATION AU LANCEMENT\n');
  say('1. Textes juridiques et pages d\'information : champs [ … ] à compléter');
  for (const f of TEXT_FILES) {
    const path = join(ROOT, f);
    if (!existsSync(path)) continue;
    const found = findPlaceholders(readFileSync(path, 'utf8'));
    outstanding += found.length;
    say(`   ${f} : ${found.length === 0 ? 'aucun champ restant' : `${found.length} champ(s)`}`);
    for (const p of found) say(`     ligne ${p.line} : ${p.text}`);
  }

  const envPath = envArg ? resolve(envArg) : existsSync(join(ROOT, 'infra/docker/prod.env')) ? join(ROOT, 'infra/docker/prod.env') : join(ROOT, 'infra/docker/prod.env.example');
  const isExample = envPath.endsWith('.example');
  say(`\n2. Variables d'environnement (${envPath.replace(ROOT + '/', '')}${isExample ? ' : modèle, créez infra/docker/prod.env à partir de lui' : ''})`);
  const missing = missingEnv(parseEnv(readFileSync(envPath, 'utf8')));
  outstanding += missing.length;
  if (missing.length === 0) say('   Rien à fournir.');
  for (const m of missing) say(`   - ${m.key} : ${m.why}`);

  say('\n3. À valider hors du code (voir docs/A_COMPLETER.md)');
  for (const t of ['Société constituée, formalités auprès de l\'APDP', 'Textes juridiques relus par un avocat', 'Assurance des passagers (réponse écrite des assureurs)', 'Marque YENAWA (disponibilité OAPI)', 'Essais réels : FedaPay, Twilio (+229, MTN/Moov), Resend, Google Maps']) say(`   - ${t}`);

  say(`\n${outstanding === 0 ? 'Rien à compléter dans le code et la configuration.' : `${outstanding} point(s) à compléter avant le lancement.`}`);
  process.exit(strict && outstanding > 0 ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
