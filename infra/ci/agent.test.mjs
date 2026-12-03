// Tests de l'agent d'intégration continue : `node --test infra/ci/agent.test.mjs` (aucune dépendance, aucun réseau).
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { STAGES, sourceHead, branchFromRef, csv, parseArgs, parsePush, pickStages, renderBadge, renderHtml, renderMarkdown, summarize, verifyWebhook } from './agent.mjs';

const SHA = 'a'.repeat(40);

test('parseArgs : commande, valeurs et drapeaux ; refuse une option sans valeur', () => {
  assert.deepEqual(parseArgs(['run', '--ref', 'main', '--deploy']), { command: 'run', opts: { ref: 'main', deploy: true } });
  assert.equal(parseArgs([]).command, 'help');
  assert.throws(() => parseArgs(['run', '--ref']), /demande une valeur/);
  assert.throws(() => parseArgs(['run', 'oups']), /inattendu/);
});

test('pickStages : filtre par --only / --skip et refuse une étape inconnue', () => {
  assert.deepEqual(pickStages(STAGES, ['lint', 'test']).map((s) => s.id), ['lint', 'test']);
  assert.ok(!pickStages(STAGES, [], ['docker']).some((s) => s.id === 'docker'));
  assert.throws(() => pickStages(STAGES, ['nimporte']), /étape inconnue/);
});

test('le pipeline reprend toutes les vérifications de l’ancien workflow GitHub', () => {
  const ids = STAGES.map((s) => s.id);
  for (const id of ['install', 'prisma-generate', 'prisma-migrate', 'lint', 'typecheck', 'test', 'build', 'infra-scripts', 'mobile', 'audit', 'docker']) assert.ok(ids.includes(id), id);
  assert.equal(new Set(ids).size, ids.length, 'identifiants uniques');
  assert.equal(STAGES.find((s) => s.id === 'prisma-migrate').needs, 'db');
  assert.equal(STAGES.find((s) => s.id === 'docker').blocking, false);
});

test('branchFromRef / csv', () => {
  assert.equal(branchFromRef('refs/heads/feature/x'), 'feature/x');
  assert.equal(branchFromRef('refs/tags/v1'), null);
  assert.deepEqual(csv('main, develop,'), ['main', 'develop']);
  assert.deepEqual(csv(undefined), []);
});

test('verifyWebhook : GitHub, Gitea et GitLab ; refuse signature fausse, absente ou secret vide', () => {
  const secret = 'un-secret-de-seize-caracteres';
  const body = Buffer.from('{"a":1}');
  const hex = createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(verifyWebhook({ 'x-hub-signature-256': `sha256=${hex}` }, body, secret), true);
  assert.equal(verifyWebhook({ 'x-gitea-signature': hex }, body, secret), true);
  assert.equal(verifyWebhook({ 'x-gitlab-token': secret }, body, secret), true);
  assert.equal(verifyWebhook({ 'x-hub-signature-256': `sha256=${'0'.repeat(64)}` }, body, secret), false);
  assert.equal(verifyWebhook({ 'x-hub-signature-256': `sha256=${hex}` }, Buffer.from('{"a":2}'), secret), false, 'corps modifié');
  assert.equal(verifyWebhook({ 'x-gitlab-token': 'faux' }, body, secret), false);
  assert.equal(verifyWebhook({}, body, secret), false);
  assert.equal(verifyWebhook({ 'x-hub-signature-256': `sha256=${hex}` }, body, ''), false);
});

test('parsePush : branche et commit ; ignore tags, suppression de branche et commit invalide', () => {
  assert.deepEqual(parsePush({ ref: 'refs/heads/main', after: SHA }), { branch: 'main', sha: SHA });
  assert.deepEqual(parsePush({ ref: 'refs/heads/main', checkout_sha: SHA }), { branch: 'main', sha: SHA });
  assert.equal(parsePush({ ref: 'refs/tags/v1', after: SHA }), null);
  assert.equal(parsePush({ ref: 'refs/heads/main', after: '0'.repeat(40) }), null);
  assert.equal(parsePush({ ref: 'refs/heads/main', after: 'pas-un-sha' }), null);
  assert.equal(parsePush(null), null);
});

const run = (stages) => ({ sha: SHA, branch: 'main', startedAt: '2030-01-01T00:00:00Z', durationMs: 5000, db: 'base test', stages });
const st = (id, status, blocking = true) => ({ id, title: id, status, blocking, durationMs: 1000, log: `${id}.log`, note: '' });

test('summarize : un échec bloquant fait échouer ; un échec d’information ou une étape sautée non', () => {
  assert.equal(summarize([st('a', 'passed'), st('b', 'failed')]).ok, false);
  const s = summarize([st('a', 'passed'), st('b', 'failed', false), st('c', 'skipped')]);
  assert.equal(s.ok, true);
  assert.deepEqual(s.warned, ['b']);
  assert.deepEqual(s.skipped, ['c']);
});

test('rapports : Markdown et HTML disent le résultat, et l’HTML échappe le contenu', () => {
  const ok = run([st('a', 'passed')]);
  assert.match(renderMarkdown(ok), /RÉUSSIE/);
  const ko = run([st('a', 'failed')]);
  assert.match(renderMarkdown(ko), /ÉCHEC/);
  assert.match(renderMarkdown(ko), /Étapes en échec : a/);
  const evil = run([{ ...st('a', 'passed'), title: '<script>alert(1)</script>', note: '"><img src=x>' }]);
  const html = renderHtml(evil);
  assert.ok(!html.includes('<script>alert'));
  assert.ok(!html.includes('<img src=x>'));
});

test('badge : trois états', () => {
  assert.match(renderBadge('CI', true), /réussie/);
  assert.match(renderBadge('CI', false), /échec/);
  assert.match(renderBadge('CI', null), /inconnu/);
});

test('sourceHead : le HEAD demandé est celui du dépôt source, y compris après un changement de branche', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ci-head-'));
  const git = (...a) => spawnSync('git', ['-C', dir, '-c', 'user.email=a@b.c', '-c', 'user.name=t', ...a], { encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  writeFileSync(join(dir, 'a.txt'), '1');
  git('add', '-A'); git('commit', '-qm', 'un');
  const first = git('rev-parse', 'HEAD').stdout.trim();
  assert.equal(sourceHead(dir), first);
  git('checkout', '-q', '-b', 'autre');
  writeFileSync(join(dir, 'a.txt'), '2');
  git('commit', '-qam', 'deux');
  const second = git('rev-parse', 'HEAD').stdout.trim();
  assert.notEqual(second, first);
  assert.equal(sourceHead(dir), second, 'après un changement de branche, HEAD suit la branche courante');
  assert.throws(() => sourceHead(join(tmpdir(), 'ci-inexistant-xyz')), /introuvable/);
});
