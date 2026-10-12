/**
 * Test de fumée de bout en bout du back-office, contre une API et un serveur Next réellement lancés.
 *
 *   ADMIN_URL=http://localhost:3001 API_URL=http://localhost:3000/api/v1 \
 *   ADMIN_PHONE=+22900000002 OTHER_PHONE=+22900000003 API_LOG=/tmp/api.log node scripts/smoke.mjs
 *
 * Prérequis : le compte ADMIN_PHONE est super-administrateur (`pnpm --filter @covoiturage/api admin:create`),
 * l'API tourne en NODE_ENV=development (le code OTP est lisible dans son journal, API_LOG).
 * Le script pilote les formulaires comme un navigateur sans JavaScript (champs cachés d'actions serveur compris).
 */
import { readFileSync } from 'node:fs';

const ADMIN = process.env.ADMIN_URL ?? 'http://localhost:3001';
const API = process.env.API_URL ?? 'http://localhost:3000/api/v1';
const PHONE = process.env.ADMIN_PHONE;
const OTHER = process.env.OTHER_PHONE;
const LOG = process.env.API_LOG;
if (!PHONE || !OTHER || !LOG) throw new Error('ADMIN_PHONE, OTHER_PHONE et API_LOG sont requis');

let failures = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? '  ✓' : '  ✗'} ${msg}`);
  if (!cond) failures++;
};
const section = (t) => console.log(`\n${t}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Navigateur minimal : conserve les cookies, ne suit pas les redirections automatiquement. */
class Browser {
  jar = new Map();
  rawCookies = [];

  async request(path, init = {}) {
    const headers = { ...(init.headers ?? {}), cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join('; ') };
    const res = await fetch(`${ADMIN}${path}`, { ...init, headers, redirect: 'manual' });
    for (const line of res.headers.getSetCookie()) {
      this.rawCookies.push(line);
      const [pair, ...attrs] = line.split(';').map((s) => s.trim());
      const eq = pair.indexOf('=');
      const name = pair.slice(0, eq);
      const value = pair.slice(eq + 1);
      const expired = attrs.some((a) => /^max-age=0$/i.test(a)) || attrs.some((a) => /^expires=/i.test(a) && new Date(a.slice(8)) < new Date());
      if (expired || value === '') this.jar.delete(name);
      else this.jar.set(name, value);
    }
    return res;
  }

  /** Émule FlashView : une fois la page affichée, le navigateur efface le cookie du message. */
  clearFlash() {
    this.jar.delete('cb_flash');
  }

  /** Suit les redirections (comme un navigateur) et renvoie la page finale. */
  async visit(path) {
    let res = await this.request(path);
    for (let i = 0; i < 5 && res.status >= 300 && res.status < 400; i++) res = await this.request(new URL(res.headers.get('location'), ADMIN).pathname + new URL(res.headers.get('location'), ADMIN).search);
    return { res, html: await res.text() };
  }
}

/** Soumission vers l'URL de la page courante (les actions serveur répondent sur la page qui les porte). */
async function post(browser, pagePath, html, marker, fields, headers = {}) {
  const forms = [...html.matchAll(/<form[\s\S]*?<\/form>/g)].map((m) => m[0]);
  const form = forms.find((f) => f.includes(marker));
  if (!form) throw new Error(`formulaire introuvable : ${marker}`);
  const data = new FormData();
  for (const m of form.matchAll(/<input[^>]*type="hidden"[^>]*>/g)) {
    const name = /name="([^"]+)"/.exec(m[0])?.[1];
    const value = /value="([^"]*)"/.exec(m[0])?.[1] ?? '';
    if (name) data.set(name, value.replace(/&amp;/g, '&'));
  }
  for (const [k, v] of Object.entries(fields)) data.set(k, v);
  return browser.request(pagePath, { method: 'POST', body: data, headers });
}

async function lastOtp(phone, since) {
  for (let i = 0; i < 40; i++) {
    const lines = logLines().slice(since);
    const hits = lines.filter((l) => l.includes(phone) && l.includes('Votre code'));
    if (hits.length) return /Votre code Covoiturage : (\d{6})/.exec(hits.at(-1))[1];
    await sleep(250);
  }
  throw new Error(`code OTP introuvable pour ${phone}`);
}
const logLines = () => readFileSync(LOG, 'utf8').split(/\r?\n/).filter(Boolean); // sans la ligne vide finale
const logLength = () => logLines().length;

async function login(browser, phone) {
  let { html } = await browser.visit('/login');
  const since = logLength();
  await post(browser, '/login', html, 'name="phone"', { phone });
  ({ html } = await browser.visit('/login'));
  if (!html.includes('name="code"')) return { html, ok: false };
  const code = await lastOtp(phone, since);
  const res = await post(browser, '/login', html, 'name="code"', { code });
  // Succès = redirection vers la racine ; un refus redirige vers /login avec un message.
  const target = res.headers.get('location') ? new URL(res.headers.get('location'), ADMIN).pathname : null;
  return { res, ok: target === '/' };
}

// ----------------------------------------------------------------------------

section('1. Accès sans session');
{
  const b = new Browser();
  const res = await b.request('/');
  ok(res.status === 307 && new URL(res.headers.get('location'), ADMIN).pathname === '/login', 'la racine redirige vers /login');
  const { res: lr, html } = await b.visit('/login');
  ok(lr.status === 200 && html.includes('Recevoir mon code'), 'la page de connexion s’affiche');
  const csp = lr.headers.get('content-security-policy') ?? '';
  const nonce = /'nonce-([^']+)'/.exec(csp)?.[1];
  ok(!!nonce && html.includes(`nonce="${nonce}"`), 'la CSP porte un nonce repris par les scripts de la page');
  ok(csp.includes("frame-ancestors 'none'") && !/script-src[^;]*unsafe-inline/.test(csp), 'CSP : pas de cadre, pas de script en ligne non signé');
  ok((lr.headers.get('cache-control') ?? '').includes('no-store'), 'pages non mises en cache');
  ok(lr.headers.get('x-content-type-options') === 'nosniff' && lr.headers.get('x-frame-options') === 'DENY' && lr.headers.get('referrer-policy') === 'no-referrer', 'en-têtes de sécurité présents');
  ok(!lr.headers.get('x-powered-by'), 'la technologie du serveur n’est pas annoncée');
  const export403 = await b.request('/api/export/users');
  ok(export403.status === 307 || export403.status === 303, 'l’export sans session est refusé');
  const nonAdminPage = await b.request('/settings');
  ok(nonAdminPage.status === 307, 'une page protégée redirige vers la connexion');
}

section('2. Compte sans rôle d’administration');
{
  const b = new Browser();
  const r = await login(b, OTHER);
  ok(!r.ok, 'la connexion d’un compte ordinaire est refusée');
  const { html } = await b.visit('/login');
  ok(html.includes('pas accès au back-office'), 'message explicite affiché');
  ok(![...b.jar.keys()].some((k) => k.startsWith('cb_access')), 'aucun jeton d’accès conservé');
}

section('3. Connexion d’un super-administrateur');
const admin = new Browser();
{
  const r = await login(admin, PHONE);
  ok(r.ok, 'connexion par code SMS réussie');
  const setCookies = admin.rawCookies.filter((c) => c.startsWith('cb_access') || c.startsWith('cb_refresh'));
  ok(setCookies.length === 2 && setCookies.every((c) => /HttpOnly/i.test(c) && /SameSite=Strict/i.test(c)), 'jetons en cookies HttpOnly + SameSite=Strict');
  ok(!setCookies.some((c) => /max-age=\d{6,}/i.test(c)), 'durée de session bornée (< 12 h + marge)');
  const { res, html } = await admin.visit('/');
  ok(res.status === 200 && html.includes('Tableau de bord'), 'le tableau de bord s’affiche');
  ok(html.includes('Journal d&#x27;audit') || html.includes("Journal d'audit") || html.includes('Journal d’audit'), 'le menu du super-administrateur est complet');
  ok(!/eyJ[A-Za-z0-9_-]{10,}\./.test(html), 'aucun jeton n’apparaît dans la page');
  ok(html.includes('Aller au contenu'), 'lien d’évitement pour la navigation au clavier');
}

section('4. Toutes les sections se chargent');
for (const [path, text] of [
  ['/', 'Tableau de bord'], ['/drivers', 'Dossiers conducteurs'], ['/users', 'Utilisateurs'], ['/trips', 'Trajets'], ['/reports', 'Signalements'],
  ['/emergencies', 'Urgences'], ['/abuse', 'Comportements inhabituels'], ['/reviews', 'Avis à modérer'], ['/meeting-points', 'Points de rendez-vous'],
  ['/exports', 'Exports'], ['/settings', 'Paramètres'], ['/roles', 'Administrateurs'], ['/audit', 'audit'],
]) {
  const { res, html } = await admin.visit(path);
  ok(res.status === 200 && html.includes(text), `${path} → 200`);
}
{
  const { res } = await admin.visit('/drivers?status=INCONNU');
  ok(res.status === 200, `un filtre invalide est ignoré sans erreur serveur (HTTP ${res.status})`);
  const bad = await admin.visit('/audit?actorId=pas-un-uuid&before=hier');
  ok(bad.res.status === 200, `un identifiant ou une date invalides sont ignorés (HTTP ${bad.res.status})`);
  const { html } = await admin.visit('/users?search=%3Cscript%3Ealert(1)%3C/script%3E');
  ok(!html.includes('<script>alert(1)</script>'), 'une recherche contenant du HTML est échappée');
}

section('5. Message flash à usage unique et modification d’un paramètre');
{
  const page = await admin.visit('/settings');
  const res = await post(admin, '/settings', page.html, 'name="value"', { value: '7' });
  ok(res.status === 303, 'la modification est enregistrée (redirection)');
  const first = await admin.visit('/settings');
  ok(first.html.includes('Paramètre enregistré.'), 'le message de confirmation s’affiche');
  admin.clearFlash(); // le navigateur efface le cookie une fois le message affiché
  const second = await admin.visit('/settings');
  ok(!second.html.includes('Paramètre enregistré.'), 'le message ne s’affiche qu’une fois');
  ok(second.html.includes('value="7"') || second.html.includes('defaultValue'), 'la nouvelle valeur est affichée');
  // Valeur hors bornes : l'API refuse, un message d'erreur clair est affiché
  const p2 = await admin.visit('/settings');
  await post(admin, '/settings', p2.html, 'name="value"', { value: '0' });
  const err = await admin.visit('/settings');
  ok(/role="alert"/.test(err.html), 'une valeur hors bornes affiche une erreur');
  admin.clearFlash();
  // Un vieux cookie (plus de 30 s) n'est jamais affiché
  const stale = encodeURIComponent(JSON.stringify({ type: 'ok', text: 'ANCIEN MESSAGE', id: 'x', t: Date.now() - 120_000 }));
  admin.jar.set('cb_flash', stale);
  ok(!(await admin.visit('/settings')).html.includes('ANCIEN MESSAGE'), 'un message périmé n’est pas affiché');
  admin.clearFlash();
  // Remise à la valeur par défaut
  const p3 = await admin.visit('/settings');
  await post(admin, '/settings', p3.html, 'name="value"', { value: '6' });
}

section('6. Export CSV');
{
  const res = await admin.request('/api/export/trips');
  const text = await res.text();
  ok(res.status === 200 && (res.headers.get('content-type') ?? '').includes('text/csv'), 'export des trajets en CSV');
  ok(text.includes('driverId'), 'le fichier contient l’en-tête attendu');
  ok((await admin.request('/api/export/inconnu')).status === 404, 'un export inconnu donne 404');
}

section('7. Rafraîchissement transparent du jeton');
{
  const oldRefresh = admin.jar.get('cb_refresh');
  admin.jar.delete('cb_access'); // le navigateur a perdu l'expiration du jeton d'accès
  const { res, html } = await admin.visit('/');
  ok(res.status === 200 && html.includes('Tableau de bord'), 'la page se charge malgré l’absence de jeton d’accès');
  ok(admin.jar.has('cb_access') && admin.jar.get('cb_refresh') !== oldRefresh, 'nouveaux jetons émis (rotation)');
  const reuse = await fetch(`${API}/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: oldRefresh }) });
  ok(reuse.status === 401, 'l’ancien jeton de rafraîchissement ne fonctionne plus');
}

section('8. Déconnexion');
{
  const refresh = admin.jar.get('cb_refresh');
  const res = await admin.request('/logout');
  ok(res.status === 307 && !admin.jar.has('cb_access') && !admin.jar.has('cb_refresh'), 'cookies effacés');
  const after = await admin.request('/');
  ok(after.status === 307, 'la racine redirige de nouveau vers la connexion');
  const api = await fetch(`${API}/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: refresh }) });
  ok(api.status === 401, 'la session est aussi révoquée côté API');
}

section('9. Limites de débit par visiteur (le serveur du back-office ne doit pas être le seul « client » vu par l’API)');
{
  // Plusieurs visiteurs différents (adresses transmises par le reverse proxy) ne se bloquent pas entre eux.
  const attempt = async (ip, phone) => {
    const b = new Browser();
    const { html } = await b.visit('/login');
    await post(b, '/login', html, 'name="phone"', { phone }, { 'x-forwarded-for': ip });
    const page = (await b.visit('/login')).html;
    return page.includes('name="code"') ? 'envoyé' : /Trop de demandes|Too Many/i.test(page) ? 'limité' : 'autre';
  };
  const results = [];
  for (let i = 0; i < 7; i++) results.push(await attempt('203.0.113.50', `+2290000${2000 + i}`)); // un même visiteur insiste
  ok(results.slice(0, 5).every((r) => r === 'envoyé') && results.slice(5).every((r) => r === 'limité'), `un visiteur qui insiste est limité après 5 demandes (${results.join(', ')})`);
  ok((await attempt('203.0.113.51', '+22900002100')) === 'envoyé', 'un autre visiteur n’est pas pénalisé');
}

console.log(failures ? `\n${failures} vérification(s) en échec` : '\nToutes les vérifications passent');
process.exit(failures ? 1 : 0);
