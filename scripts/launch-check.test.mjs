// `node --test scripts/launch-check.test.mjs`
import assert from 'node:assert/strict';
import test from 'node:test';
import { findPlaceholders, missingEnv, parseEnv } from './launch-check.mjs';

test('findPlaceholders : champs [ … ] dans les chaînes seulement, pas dans le code', () => {
  const src = [
    "const X: Record<string, string> = {};",
    "const L = ['TERMS', 'PRIVACY'];",
    "      \"Société : [raison sociale], capital [montant] FCFA.\",",
    "      'Droit applicable : droit béninois. [Médiation à préciser.]',",
    "      `rien ici`,",
  ].join('\n');
  const f = findPlaceholders(src);
  assert.deepEqual(f.map((x) => x.text), ['[raison sociale]', '[montant]', '[Médiation à préciser.]']);
  assert.deepEqual(f.map((x) => x.line), [3, 3, 4]);
});

test('parseEnv : ignore commentaires et lignes vides, retire les guillemets', () => {
  assert.deepEqual(parseEnv('# c\nA=1\n\nB="x y"\nC='), { A: '1', B: 'x y', C: '' });
});

const full = { API_DOMAIN: 'api.yenawa.bj', ADMIN_DOMAIN: 'admin.yenawa.bj', WEB_DOMAIN: 'app.yenawa.bj', POSTGRES_PASSWORD: 'p', PUBLIC_BASE_URL: 'https://api.yenawa.bj', CORS_ORIGINS: 'https://admin.yenawa.bj', JWT_ACCESS_SECRET: 'a', JWT_REFRESH_SECRET: 'b', S3_ENDPOINT: 'https://s3.x', S3_BUCKET: 'b', S3_ACCESS_KEY: 'k', S3_SECRET_KEY: 's', GOOGLE_MAPS_API_KEY: 'g', CONTACT_EMAIL: 'contact@yenawa.bj', SMS_PROVIDER: 'twilio', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_FROM: 'YENAWA', PAYMENT_PROVIDER: 'fedapay', FEDAPAY_SECRET_KEY: 'f', FEDAPAY_WEBHOOK_SECRET: 'w', LEGAL_TEXTS_VALIDATED: 'true' };

test('missingEnv : une configuration complète ne demande rien', () => {
  assert.deepEqual(missingEnv(full), []);
});

test('missingEnv : demande ce qui dépend des fournisseurs choisis', () => {
  const keys = (e) => missingEnv(e).map((m) => m.key);
  assert.ok(keys({ ...full, TWILIO_AUTH_TOKEN: '' }).includes('TWILIO_AUTH_TOKEN'));
  assert.ok(keys({ ...full, TWILIO_FROM: '' }).includes('TWILIO_MESSAGING_SERVICE_SID / TWILIO_FROM'));
  assert.ok(keys({ ...full, SMS_PROVIDER: 'console' }).includes('SMS_PROVIDER'));
  assert.ok(keys({ ...full, PAYMENT_PROVIDER: 'stub' }).includes('PAYMENT_PROVIDER'));
  assert.ok(keys({ ...full, EMAIL_PROVIDER: 'resend' }).includes('RESEND_API_KEY'));
  assert.ok(!keys(full).includes('RESEND_API_KEY'), 'Resend est facultatif');
  assert.ok(keys({ ...full, API_DOMAIN: 'api.exemple.bj' }).includes('API_DOMAIN'));
  assert.ok(keys({ ...full, LEGAL_TEXTS_VALIDATED: 'false' }).includes('LEGAL_TEXTS_VALIDATED'));
});
