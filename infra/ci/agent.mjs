#!/usr/bin/env node
/**
 * Agent d'intégration continue auto-hébergé : remplace GitHub Actions (aucun service externe, aucune facturation, aucune dépendance npm).
 *
 *   node infra/ci/agent.mjs run    [--ref REF] [--repo CHEMIN_OU_URL] [--only a,b] [--skip a,b] [--deploy]
 *   node infra/ci/agent.mjs watch  [--branches main] [--interval 60] [--repo CHEMIN_OU_URL] [--only a,b] [--skip a,b] [--deploy]
 *   node infra/ci/agent.mjs serve  [--port 9100] [--host 127.0.0.1] [--branches main] [--repo CHEMIN_OU_URL] [--deploy]
 *   node infra/ci/agent.mjs status
 *   node infra/ci/agent.mjs stages
 *
 * Il fait ce que faisait le workflow GitHub : installe, génère Prisma, lint, types, tests (dont intégration sur PostgreSQL/PostGIS),
 * constructions, scripts d'exploitation, application mobile, audit des dépendances, images Docker ; puis (option --deploy, branche main,
 * tout vert) déploie avec `infra/scripts/deploy.sh --build`. Rapports dans .ci/reports/<commit>/ (index.html, report.md, result.json, un
 * journal par étape). Voir infra/ci/README.md.
 */
import { spawn, spawnSync } from 'node:child_process';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, appendFileSync, createWriteStream } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, '..', '..');

// ------------------------------------------------------------------------------------------------ étapes
/**
 * `blocking: false` : l'échec est signalé mais ne fait pas échouer l'exécution (information).
 * `needs: 'db'` : exige une base PostgreSQL/PostGIS ; `needs: 'docker'` : exige Docker. Une étape sans son prérequis est « sautée » et le rapport le dit.
 */
export const STAGES = [
  { id: 'install', title: 'Installation des dépendances', cmd: 'pnpm install --frozen-lockfile' },
  { id: 'prisma-generate', title: 'Client Prisma', cmd: 'pnpm --filter @covoiturage/api prisma:generate' },
  { id: 'prisma-migrate', title: 'Migrations de la base de test', cmd: 'pnpm --filter @covoiturage/api prisma:deploy', needs: 'db' },
  { id: 'lint', title: 'Lint', cmd: 'pnpm lint' },
  { id: 'typecheck', title: 'Typage TypeScript', cmd: 'pnpm typecheck' },
  { id: 'test', title: 'Tests (unitaires et intégration)', cmd: 'pnpm test', env: { CI: '1' }, dbEnv: true },
  { id: 'build', title: 'Constructions (API, site, console)', cmd: 'pnpm build' },
  { id: 'infra-scripts', title: 'Scripts d\'exploitation', cmd: 'bash infra/scripts/test/run.sh' },
  { id: 'mobile', title: 'Application mobile (types et tests)', cwd: 'apps/mobile', cmd: 'npm ci && npm run typecheck && npm test' },
  { id: 'audit', title: 'Audit des dépendances (critique)', cmd: 'pnpm audit --prod --audit-level=critical' },
  { id: 'audit-high', title: 'Audit des dépendances (haute, information)', cmd: 'pnpm audit --prod --audit-level=high', blocking: false },
  { id: 'docker', title: 'Images Docker', needs: 'docker', blocking: false, cmd: 'for a in api admin web; do docker build -f apps/$a/Dockerfile -t ci-covoiturage-$a:$CI_SHA . || exit 1; done' },
  { id: 'launch-check', title: 'Préparation au lancement (information)', cmd: 'node scripts/launch-check.mjs', blocking: false },
];

export function pickStages(all, only = [], skip = []) {
  const ids = new Set(all.map((s) => s.id));
  for (const x of [...only, ...skip]) if (!ids.has(x)) throw new Error(`étape inconnue : « ${x} » (voir « stages »)`);
  return all.filter((s) => (only.length === 0 || only.includes(s.id)) && !skip.includes(s.id));
}

// ------------------------------------------------------------------------------------------------ utilitaires purs (testés)
export function parseArgs(argv) {
  const [command = 'help', ...rest] = argv;
  const opts = {};
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (!a.startsWith('--')) throw new Error(`argument inattendu : ${a}`);
    const key = a.slice(2);
    if (['deploy', 'no-clean', 'help'].includes(key)) opts[key] = true;
    else {
      const v = rest[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`--${key} demande une valeur`);
      opts[key] = v;
    }
  }
  return { command, opts };
}

export const csv = (v) => (v ? String(v).split(',').map((s) => s.trim()).filter(Boolean) : []);

export function branchFromRef(ref) {
  const m = /^refs\/heads\/(.+)$/.exec(ref ?? '');
  return m ? m[1] : null;
}

/** Signature de webhook : GitHub/Forgejo/Gitea (HMAC-SHA256 en hexadécimal) ou jeton GitLab (X-Gitlab-Token). Comparaison à temps constant. */
export function verifyWebhook(headers, rawBody, secret) {
  if (!secret) return false;
  const eq = (a, b) => {
    const x = Buffer.from(String(a)), y = Buffer.from(String(b));
    return x.length === y.length && timingSafeEqual(x, y);
  };
  const hex = createHmac('sha256', secret).update(rawBody).digest('hex');
  const gh = headers['x-hub-signature-256'];
  if (gh) return eq(gh, `sha256=${hex}`);
  const gitea = headers['x-gitea-signature'] ?? headers['x-forgejo-signature'];
  if (gitea) return eq(gitea, hex);
  const gl = headers['x-gitlab-token'];
  if (gl) return eq(gl, secret);
  return false;
}

/** Commit et branche d'un évènement « push » (formats GitHub, Gitea, GitLab). `null` si ce n'est pas un push exploitable. */
export function parsePush(body) {
  const sha = body?.after ?? body?.checkout_sha;
  const branch = branchFromRef(body?.ref);
  if (!branch || !/^[0-9a-f]{40}$/.test(sha ?? '') || /^0+$/.test(sha)) return null;
  return { branch, sha };
}

export function summarize(results) {
  const failed = results.filter((r) => r.status === 'failed' && r.blocking);
  const warned = results.filter((r) => r.status === 'failed' && !r.blocking);
  const skipped = results.filter((r) => r.status === 'skipped');
  return { ok: failed.length === 0, failed: failed.map((r) => r.id), warned: warned.map((r) => r.id), skipped: skipped.map((r) => r.id) };
}

const ICON = { passed: 'OK', failed: 'ECHEC', skipped: 'SAUTÉE' };
export function renderMarkdown(run) {
  const s = summarize(run.stages);
  const lines = [
    `# Intégration continue : ${s.ok ? 'RÉUSSIE' : 'ÉCHEC'}`,
    '',
    `- Commit : \`${run.sha}\` (branche ${run.branch ?? 'inconnue'})`,
    `- Début : ${run.startedAt} · Durée : ${Math.round(run.durationMs / 1000)} s`,
    `- Base de test : ${run.db}`,
    '',
    '| Étape | Résultat | Durée | Remarque |',
    '|---|---|---|---|',
    ...run.stages.map((r) => `| ${r.title} | ${ICON[r.status]}${r.status === 'failed' && !r.blocking ? ' (non bloquant)' : ''} | ${Math.round(r.durationMs / 1000)} s | ${r.note ?? ''} |`),
  ];
  if (!s.ok) lines.push('', `Étapes en échec : ${s.failed.join(', ')}. Journaux : un fichier par étape à côté de ce rapport.`);
  if (s.skipped.length) lines.push('', `Étapes sautées (prérequis absent) : ${s.skipped.join(', ')}.`);
  return lines.join('\n') + '\n';
}

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export function renderHtml(run) {
  const s = summarize(run.stages);
  const rows = run.stages.map((r) => `<tr><td>${esc(r.title)}</td><td class="${r.status}">${ICON[r.status]}${r.status === 'failed' && !r.blocking ? ' (non bloquant)' : ''}</td><td>${Math.round(r.durationMs / 1000)} s</td><td>${esc(r.note ?? '')} ${r.log ? `<a href="${esc(r.log)}">journal</a>` : ''}</td></tr>`).join('');
  return `<!doctype html><meta charset="utf-8"><title>CI ${esc(run.sha.slice(0, 8))}</title><style>body{font:15px system-ui;margin:2rem;color:#0b1b33}table{border-collapse:collapse}td,th{border:1px solid #e3e8ef;padding:.4rem .7rem;text-align:left}.passed{color:#137a3a}.failed{color:#b42318}.skipped{color:#5b6b82}h1{color:${s.ok ? '#137a3a' : '#b42318'}}</style><h1>${s.ok ? 'Réussie' : 'Échec'} : ${esc(run.sha.slice(0, 8))}</h1><p>Branche ${esc(run.branch ?? '?')} · ${esc(run.startedAt)} · ${Math.round(run.durationMs / 1000)} s · base : ${esc(run.db)}</p><table><tr><th>Étape</th><th>Résultat</th><th>Durée</th><th>Remarque</th></tr>${rows}</table>`;
}

export function renderBadge(label, ok) {
  const color = ok === null ? '#5b6b82' : ok ? '#137a3a' : '#b42318';
  const text = ok === null ? 'inconnu' : ok ? 'réussie' : 'échec';
  const w1 = 6 * label.length + 14, w2 = 6 * text.length + 14;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w1 + w2}" height="20" role="img" aria-label="${esc(label)}: ${text}"><rect width="${w1}" height="20" fill="#33445c"/><rect x="${w1}" width="${w2}" height="20" fill="${color}"/><g fill="#fff" font-family="Verdana,sans-serif" font-size="11"><text x="7" y="14">${esc(label)}</text><text x="${w1 + 7}" y="14">${text}</text></g></svg>`;
}

// ------------------------------------------------------------------------------------------------ exécution
const HOME = process.env.CI_HOME ? resolve(process.env.CI_HOME) : join(REPO_ROOT, '.ci');
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', ...opts });
const log = (m) => process.stdout.write(`[ci ${new Date().toISOString().slice(11, 19)}] ${m}\n`);

function ensureMirror(repo) {
  const mirror = join(HOME, 'mirror.git');
  mkdirSync(HOME, { recursive: true });
  if (!existsSync(mirror)) {
    const r = sh('git', ['clone', '--mirror', repo, mirror]);
    if (r.status !== 0) throw new Error(`clone impossible : ${r.stderr}`);
  } else {
    const r = sh('git', ['-C', mirror, 'fetch', '--prune', '--force', repo, '+refs/*:refs/*']);
    if (r.status !== 0) throw new Error(`récupération impossible : ${r.stderr}`);
  }
  return mirror;
}

/** Branche courante d'un dépôt local (`HEAD` détaché ou dépôt distant : `null`). */
export function currentBranch(repo) {
  if (!existsSync(repo)) return null;
  const r = sh('git', ['-C', repo, 'rev-parse', '--abbrev-ref', 'HEAD']);
  const b = r.status === 0 ? r.stdout.trim() : '';
  return b && b !== 'HEAD' ? b : null;
}

/**
 * Commit visé quand on demande `HEAD` : celui du DÉPÔT SOURCE (la branche en cours, ou la tête distante), jamais le HEAD du miroir interne,
 * qui reste figé sur la branche qui était courante au premier clonage.
 */
export function sourceHead(repo) {
  const r = existsSync(repo) ? sh('git', ['-C', repo, 'rev-parse', 'HEAD']) : sh('git', ['ls-remote', repo, 'HEAD']);
  const sha = (r.stdout ?? '').trim().split(/\s+/)[0];
  if (r.status !== 0 || !/^[0-9a-f]{40}$/.test(sha)) throw new Error(`HEAD introuvable dans ${repo}`);
  return sha;
}

function resolveRef(mirror, ref) {
  const r = sh('git', ['-C', mirror, 'rev-parse', '--verify', `${ref}^{commit}`]);
  if (r.status !== 0) throw new Error(`référence introuvable : ${ref}`);
  return r.stdout.trim();
}

function checkout(mirror, sha) {
  const dir = join(HOME, 'work', sha.slice(0, 12));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dirname(dir), { recursive: true });
  const c = sh('git', ['clone', '--local', '--no-checkout', mirror, dir]);
  if (c.status !== 0) throw new Error(`copie impossible : ${c.stderr}`);
  const k = sh('git', ['-C', dir, 'checkout', '--detach', sha]);
  if (k.status !== 0) throw new Error(`extraction impossible : ${k.stderr}`);
  return dir;
}

async function startDb(sha) {
  if (process.env.CI_DATABASE_URL) return { url: process.env.CI_DATABASE_URL, label: 'base fournie (CI_DATABASE_URL)', stop: async () => {} };
  if (sh('docker', ['info']).status !== 0) return { url: null, label: 'AUCUNE (ni CI_DATABASE_URL ni Docker) : tests d\'intégration sautés', stop: async () => {} };
  const name = `ci-pg-${sha.slice(0, 8)}`;
  sh('docker', ['rm', '-f', name]);
  const r = sh('docker', ['run', '-d', '--name', name, '-p', '127.0.0.1::5432', '-e', 'POSTGRES_USER=covoiturage', '-e', 'POSTGRES_PASSWORD=covoiturage', '-e', 'POSTGRES_DB=covoiturage', 'postgis/postgis:16-3.4']);
  if (r.status !== 0) return { url: null, label: `AUCUNE (Docker n'a pas démarré la base : ${r.stderr.trim().slice(0, 80)})`, stop: async () => {} };
  const port = sh('docker', ['port', name, '5432/tcp']).stdout.trim().split(':').pop();
  for (let i = 0; i < 60; i++) {
    if (sh('docker', ['exec', name, 'pg_isready', '-U', 'covoiturage']).status === 0) break;
    await new Promise((res) => setTimeout(res, 1000));
  }
  return { url: `postgresql://covoiturage:covoiturage@127.0.0.1:${port}/covoiturage?schema=public`, label: `PostGIS 16 temporaire (Docker, conteneur ${name})`, stop: async () => void sh('docker', ['rm', '-f', name]) };
}

function runStage(stage, ctx) {
  return new Promise((done) => {
    const started = Date.now();
    const logName = `${stage.id}.log`;
    const out = createWriteStream(join(ctx.reportDir, logName));
    const env = { ...process.env, CI: '1', CI_SHA: ctx.sha.slice(0, 12), FORCE_COLOR: '0', ...(stage.env ?? {}) };
    if (ctx.db.url) { env.DATABASE_URL = ctx.db.url; if (stage.dbEnv || stage.needs === 'db') env.RUN_DB_TESTS = '1'; }
    const child = spawn('bash', ['-lc', stage.cmd], { cwd: join(ctx.dir, stage.cwd ?? '.'), env, detached: true });
    const timeoutMs = Number(process.env.CI_STAGE_TIMEOUT_MIN ?? 30) * 60_000;
    const timer = setTimeout(() => { out.write(`\n[agent] délai dépassé (${timeoutMs / 60000} min) : arrêt\n`); try { process.kill(-child.pid, 'SIGKILL'); } catch {} }, timeoutMs);
    child.stdout.pipe(out, { end: false });
    child.stderr.pipe(out, { end: false });
    child.on('close', (code) => {
      clearTimeout(timer);
      out.end();
      done({ id: stage.id, title: stage.title, blocking: stage.blocking !== false, status: code === 0 ? 'passed' : 'failed', durationMs: Date.now() - started, log: logName, note: code === 0 ? '' : `code ${code}` });
    });
  });
}

async function notify(text) {
  const url = process.env.CI_NOTIFY_URL;
  if (!url) return;
  try {
    await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, content: text }), signal: AbortSignal.timeout(10_000) });
  } catch (e) {
    log(`notification impossible : ${e.message}`);
  }
}

export async function runPipeline({ repo, ref = 'HEAD', branch = null, only = [], skip = [], deploy = false }) {
  // `HEAD` désigne la tête du dépôt source ; on la lit AVANT de mettre à jour le miroir.
  const wanted = ref === 'HEAD' ? sourceHead(repo) : ref;
  const mirror = ensureMirror(repo);
  const sha = resolveRef(mirror, wanted);
  const dir = checkout(mirror, sha);
  const reportDir = join(HOME, 'reports', sha);
  rmSync(reportDir, { recursive: true, force: true });
  mkdirSync(reportDir, { recursive: true });
  const db = await startDb(sha);
  const started = Date.now();
  const startedAt = new Date().toISOString();
  const results = [];
  log(`commit ${sha.slice(0, 8)} (${branch ?? ref}) · base : ${db.label}`);
  try {
    for (const stage of pickStages(STAGES, only, skip)) {
      if (stage.needs === 'db' && !db.url) { results.push({ id: stage.id, title: stage.title, blocking: false, status: 'skipped', durationMs: 0, note: 'pas de base de test' }); continue; }
      if (stage.needs === 'docker' && sh('docker', ['info']).status !== 0) { results.push({ id: stage.id, title: stage.title, blocking: false, status: 'skipped', durationMs: 0, note: 'Docker absent' }); continue; }
      log(`→ ${stage.title}`);
      const r = await runStage(stage, { dir, sha, reportDir, db });
      results.push(r);
      log(`  ${ICON[r.status]} (${Math.round(r.durationMs / 1000)} s)`);
      // Échec bloquant : inutile de continuer (sauf les étapes d'information, déjà non bloquantes).
      if (r.status === 'failed' && r.blocking && ['install', 'prisma-generate'].includes(r.id)) break;
    }
  } finally {
    await db.stop();
  }
  const run = { sha, branch, startedAt, durationMs: Date.now() - started, db: db.label, stages: results };
  const sum = summarize(results);
  writeFileSync(join(reportDir, 'result.json'), JSON.stringify({ ...run, ok: sum.ok, summary: sum }, null, 2));
  writeFileSync(join(reportDir, 'report.md'), renderMarkdown(run));
  writeFileSync(join(reportDir, 'index.html'), renderHtml(run));
  appendFileSync(join(HOME, 'history.jsonl'), JSON.stringify({ sha, branch, at: startedAt, ok: sum.ok, failed: sum.failed }) + '\n');
  if (branch) {
    const statePath = join(HOME, 'state.json');
    const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {};
    state[branch] = { sha, ok: sum.ok, at: startedAt, failed: sum.failed };
    writeFileSync(statePath, JSON.stringify(state, null, 2));
  }
  log(sum.ok ? `RÉUSSIE (${Math.round(run.durationMs / 1000)} s)` : `ÉCHEC : ${sum.failed.join(', ')}`);
  log(`rapport : ${join(reportDir, 'index.html')}`);
  await notify(`${sum.ok ? 'CI réussie' : `CI ÉCHEC (${sum.failed.join(', ')})`} : ${sha.slice(0, 8)} sur ${branch ?? ref}`);
  rmSync(dir, { recursive: true, force: true });
  let deployed = null;
  if (deploy && sum.ok && branch === 'main') deployed = await deployRelease(sha);
  return { ...run, ok: sum.ok, summary: sum, deployed };
}

/** Déploiement sur ce serveur : extrait le commit dans le dossier de déploiement (CI_DEPLOY_DIR) puis lance deploy.sh (retour arrière automatique intégré). */
export async function deployRelease(sha) {
  const dir = process.env.CI_DEPLOY_DIR;
  if (!dir || !existsSync(join(dir, 'infra', 'scripts', 'deploy.sh'))) {
    log('déploiement ignoré : CI_DEPLOY_DIR doit désigner le dépôt installé sur ce serveur');
    return false;
  }
  log(`déploiement du commit ${sha.slice(0, 8)}`);
  const cmd = process.env.CI_DEPLOY_CMD ?? 'bash infra/scripts/deploy.sh --build';
  const steps = [['git', ['-C', dir, 'fetch', '--all', '--prune']], ['git', ['-C', dir, 'checkout', '--detach', sha]]];
  for (const [c, a] of steps) {
    const r = sh(c, a);
    if (r.status !== 0) { await notify(`Déploiement ABANDONNÉ : ${r.stderr.trim().slice(0, 200)}`); return false; }
  }
  const r = spawnSync('bash', ['-lc', cmd], { cwd: dir, stdio: 'inherit' });
  await notify(r.status === 0 ? `Déploiement réussi : ${sha.slice(0, 8)}` : `Déploiement ÉCHOUÉ (retour arrière tenté par deploy.sh) : ${sha.slice(0, 8)}`);
  return r.status === 0;
}

// ------------------------------------------------------------------------------------------------ modes
function remoteHeads(repo, branches) {
  const r = sh('git', ['ls-remote', '--heads', repo]);
  if (r.status !== 0) throw new Error(`ls-remote : ${r.stderr}`);
  const heads = {};
  for (const line of r.stdout.split('\n')) {
    const [sha, ref] = line.split('\t');
    const b = branchFromRef(ref);
    if (b && (branches.length === 0 || branches.includes(b))) heads[b] = sha;
  }
  return heads;
}

class Queue {
  constructor(job) { this.job = job; this.pending = new Map(); this.running = false; }
  push(item) { this.pending.set(item.branch, item); this.drain(); }
  async drain() {
    if (this.running) return;
    this.running = true;
    try {
      while (this.pending.size) {
        const [branch, item] = this.pending.entries().next().value;
        this.pending.delete(branch);
        try { await this.job(item); } catch (e) { log(`erreur : ${e.message}`); await notify(`CI : erreur interne : ${e.message}`); }
      }
    } finally { this.running = false; }
  }
}

async function watch(opts) {
  const repo = opts.repo ?? process.env.CI_REPO ?? REPO_ROOT;
  const branches = csv(opts.branches ?? 'main');
  const interval = Number(opts.interval ?? 60) * 1000;
  const seen = {};
  const queue = new Queue(({ branch, sha }) => runPipeline({ repo, ref: sha, branch, only: csv(opts.only), skip: csv(opts.skip), deploy: !!opts.deploy }));
  log(`surveillance de ${repo} (branches : ${branches.join(', ')}, toutes les ${interval / 1000} s)`);
  for (;;) {
    try {
      const heads = remoteHeads(repo, branches);
      for (const [branch, sha] of Object.entries(heads)) if (seen[branch] !== sha) { if (seen[branch] !== undefined || process.env.CI_RUN_ON_START === '1') queue.push({ branch, sha }); seen[branch] = sha; }
    } catch (e) { log(`surveillance : ${e.message}`); }
    await new Promise((r) => setTimeout(r, interval));
  }
}

function statusPage() {
  const statePath = join(HOME, 'state.json');
  const state = existsSync(statePath) ? JSON.parse(readFileSync(statePath, 'utf8')) : {};
  const rows = Object.entries(state).map(([b, s]) => `<tr><td>${esc(b)}</td><td class="${s.ok ? 'passed' : 'failed'}">${s.ok ? 'réussie' : 'échec : ' + esc(s.failed.join(', '))}</td><td><a href="/reports/${esc(s.sha)}/index.html">${esc(s.sha.slice(0, 8))}</a></td><td>${esc(s.at)}</td></tr>`).join('');
  return `<!doctype html><meta charset="utf-8"><title>CI</title><style>body{font:15px system-ui;margin:2rem;color:#0b1b33}table{border-collapse:collapse}td,th{border:1px solid #e3e8ef;padding:.4rem .7rem;text-align:left}.passed{color:#137a3a}.failed{color:#b42318}</style><h1>Intégration continue</h1><table><tr><th>Branche</th><th>Dernier résultat</th><th>Commit</th><th>Date</th></tr>${rows || '<tr><td colspan=4>Aucune exécution</td></tr>'}</table>`;
}

async function serve(opts) {
  const repo = opts.repo ?? process.env.CI_REPO ?? REPO_ROOT;
  const branches = csv(opts.branches ?? 'main');
  const secret = process.env.CI_WEBHOOK_SECRET;
  if (!secret || secret.length < 16) throw new Error('CI_WEBHOOK_SECRET (16 caractères minimum) est obligatoire pour recevoir des évènements');
  const queue = new Queue(({ branch, sha }) => runPipeline({ repo, ref: sha, branch, only: csv(opts.only), skip: csv(opts.skip), deploy: !!opts.deploy }));
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && url.pathname === '/') { res.setHeader('content-type', 'text/html; charset=utf-8'); return res.end(statusPage()); }
    if (req.method === 'GET' && url.pathname === '/status.json') { res.setHeader('content-type', 'application/json'); return res.end(existsSync(join(HOME, 'state.json')) ? readFileSync(join(HOME, 'state.json')) : '{}'); }
    const badge = /^\/badge\/([\w./-]+)\.svg$/.exec(url.pathname);
    if (req.method === 'GET' && badge) {
      const st = existsSync(join(HOME, 'state.json')) ? JSON.parse(readFileSync(join(HOME, 'state.json'), 'utf8'))[badge[1]] : undefined;
      res.setHeader('content-type', 'image/svg+xml'); res.setHeader('cache-control', 'no-cache');
      return res.end(renderBadge('CI', st ? st.ok : null));
    }
    const report = /^\/reports\/([0-9a-f]{40})\/([\w.-]+)$/.exec(url.pathname);
    if (req.method === 'GET' && report && existsSync(join(HOME, 'reports', report[1], report[2]))) {
      res.setHeader('content-type', report[2].endsWith('.html') ? 'text/html; charset=utf-8' : 'text/plain; charset=utf-8');
      return res.end(readFileSync(join(HOME, 'reports', report[1], report[2])));
    }
    if (req.method === 'POST' && url.pathname === '/hook') {
      const chunks = []; let size = 0;
      req.on('data', (c) => { size += c.length; if (size > 5_000_000) req.destroy(); else chunks.push(c); });
      req.on('end', () => {
        const raw = Buffer.concat(chunks);
        if (!verifyWebhook(req.headers, raw, secret)) { res.statusCode = 401; return res.end('signature invalide'); }
        let push = null;
        try { push = parsePush(JSON.parse(raw.toString('utf8'))); } catch { /* corps non JSON */ }
        if (!push || (branches.length && !branches.includes(push.branch))) { res.statusCode = 202; return res.end('ignoré'); }
        queue.push(push); res.statusCode = 202; res.end('en file');
      });
      return;
    }
    res.statusCode = 404; res.end('introuvable');
  });
  server.listen(Number(opts.port ?? 9100), opts.host ?? '127.0.0.1', () => log(`écoute sur ${opts.host ?? '127.0.0.1'}:${opts.port ?? 9100} (POST /hook, GET /)`));
}

function help() {
  process.stdout.write(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(2, 14).map((l) => l.replace(/^ ?\*? ?/, '')).join('\n') + '\n');
}

async function main() {
  const { command, opts } = parseArgs(process.argv.slice(2));
  const repo = opts.repo ?? process.env.CI_REPO ?? REPO_ROOT;
  switch (command) {
    case 'run': {
      const ref = opts.ref ?? 'HEAD';
      const res = await runPipeline({ repo, ref, branch: branchFromRef(ref) ?? (ref === 'HEAD' ? currentBranch(repo) : /^[0-9a-f]{7,40}$/.test(ref) ? null : ref), only: csv(opts.only), skip: csv(opts.skip), deploy: !!opts.deploy });
      process.exit(res.ok ? 0 : 1);
      break;
    }
    case 'watch': return watch(opts);
    case 'serve': return serve(opts);
    case 'stages': for (const s of STAGES) console.log(`${s.id.padEnd(16)} ${s.blocking === false ? '(info) ' : '       '}${s.title}${s.needs ? ` [${s.needs}]` : ''}`); return;
    case 'status': {
      const p = join(HOME, 'state.json');
      console.log(existsSync(p) ? readFileSync(p, 'utf8') : '{}');
      return;
    }
    default: return help();
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((e) => { console.error(`[ci] ${e.message}`); process.exit(2); });
}
