/**
 * Contrôle d'accès (OWASP A01) sur TOUTES les routes réellement montées : la liste est lue dans le routeur de l'application,
 * donc une route ajoutée plus tard sans protection fait échouer ce test.
 *  - sans jeton : 401 partout, sauf une liste blanche explicite de routes publiques ;
 *  - avec le jeton d'un simple utilisateur : 403 sur toutes les routes d'administration ;
 */
import { INestApplication } from '@nestjs/common';
import { Fixture, buildServices } from './helpers';
import { bootApp } from './http-kit';

const run = process.env.RUN_DB_TESTS === '1' ? describe : describe.skip;
const UUID = '00000000-0000-4000-8000-000000000000';

/** Routes volontairement publiques (méthode + chemin). Toute autre route doit répondre 401 sans jeton. */
const PUBLIC = new Set([
  'POST /api/v1/auth/otp/request',
  'POST /api/v1/auth/otp/verify',
  'POST /api/v1/auth/refresh',
  'POST /api/v1/auth/logout',
  'GET /api/v1/health',
  'GET /api/v1/health/live',
  'GET /api/v1/health/ready',
  'POST /api/v1/payments/webhooks/fedapay',
  'POST /api/v1/contact', // formulaire du site : limité à 5 par heure et par IP, champ piège
  'POST /api/v1/sms/twilio/inbound', // signature Twilio exigée (401 sinon)
  // Informations publiques par nature (barèmes, textes légaux) et lien de partage de trajet protégé par un jeton secret.
  'GET /api/v1/commissions/config',
  'GET /api/v1/cancellation-policy',
  'GET /api/v1/legal',
  'GET /api/v1/shared/:token',
]);

interface Route { method: string; path: string }

function listRoutes(app: INestApplication): Route[] {
  const inst = app.getHttpAdapter().getInstance();
  const stack = (inst.router ?? inst._router).stack as Array<{ route?: { path: string; methods: Record<string, boolean> } }>;
  const out: Route[] = [];
  for (const layer of stack) {
    if (!layer.route) continue;
    // Le gestionnaire « tout le reste » (jokers, toutes méthodes) n'est pas une route métier : 404 par construction.
    if (layer.route.path.includes('*')) continue;
    for (const m of Object.keys(layer.route.methods)) if (['get', 'post', 'put', 'patch', 'delete'].includes(m)) out.push({ method: m.toUpperCase(), path: layer.route.path });
  }
  return out;
}
const concrete = (p: string) => p.replace(/:[A-Za-z]+/g, UUID);

run('Contrôle d’accès de toutes les routes (OWASP A01)', () => {
  const s = buildServices();
  const fx = new Fixture(s);
  let app: INestApplication;
  let api: () => import('supertest').Agent;
  let userAuth: string;
  let routes: Route[];

  beforeAll(async () => {
    const kit = await bootApp(s);
    app = kit.app;
    api = kit.api as never;
    const user = await fx.user();
    userAuth = await kit.auth(user.id);
    routes = listRoutes(app);
  });
  afterAll(async () => {
    await app.close();
  });

  /** Supprimer son propre compte invaliderait le jeton de test pour la suite : cette route est exclue des parcours avec jeton. */
  const SELF_DESTRUCTIVE = new Set(['DELETE /api/v1/me']);
  const call = (r: Route, token?: string) => {
    let req = (api() as any)[r.method.toLowerCase()](concrete(r.path)) as import('supertest').Test;
    if (token) req = req.set('Authorization', token);
    return req.send(r.method === 'GET' || r.method === 'DELETE' ? undefined : {});
  };

  it('le routeur expose bien des dizaines de routes (le test ne tourne pas à vide)', () => {
    expect(routes.length).toBeGreaterThan(100);
  });

  it('sans jeton : 401 sur toute route non listée comme publique', async () => {
    const leaks: string[] = [];
    for (const r of routes) {
      if (PUBLIC.has(`${r.method} ${r.path}`)) continue;
      const res = await call(r).catch((e: Error) => ({ status: `ERREUR ${e.message}` }));
      if (res.status !== 401) leaks.push(`${r.method} ${r.path} -> ${res.status}`);
    }
    expect(leaks).toEqual([]);
  });

  it('les routes publiques ne répondent jamais par une erreur serveur à une requête vide', async () => {
    for (const r of routes.filter((x) => PUBLIC.has(`${x.method} ${x.path}`))) {
      const res = await call(r);
      expect([r.method, r.path, res.status < 500]).toEqual([r.method, r.path, true]);
    }
  });

  it('avec le jeton d’un simple utilisateur : 403 sur les routes d’administration', async () => {
    const open: string[] = [];
    for (const r of routes.filter((x) => /\/admin(\/|$)/.test(x.path) && !SELF_DESTRUCTIVE.has(`${x.method} ${x.path}`))) {
      const res = await call(r, userAuth);
      if (res.status !== 403) open.push(`${r.method} ${r.path} -> ${res.status}`);
    }
    expect(open).toEqual([]);
  });

  it('les routes réservées au personnel hors du préfixe /admin refusent aussi un simple utilisateur (403)', async () => {
    const STAFF_ONLY = [
      'GET /api/v1/identity/:id/document-url', 'GET /api/v1/identity/pending', 'POST /api/v1/identity/approve/:id', 'POST /api/v1/identity/reject/:id',
      'GET /api/v1/transactions/audit', 'POST /api/v1/disputes/:paymentId/freeze-payout', 'POST /api/v1/disputes/:paymentId/release',
      'POST /api/v1/incidents/:id/resolve', 'PUT /api/v1/incidents/:id', 'POST /api/v1/notifications/send', 'POST /api/v1/payments/:id/refund',
      'POST /api/v1/payouts/schedule', 'POST /api/v1/vehicles/:id/verify', 'DELETE /api/v1/ratings/:id',
    ];
    const known = new Set(routes.map((r) => `${r.method} ${r.path}`));
    for (const k of STAFF_ONLY) expect([k, known.has(k)]).toEqual([k, true]);
    const open: string[] = [];
    for (const k of STAFF_ONLY) {
      const [method, path] = k.split(' ');
      const res = await call({ method, path }, userAuth);
      if (res.status !== 403) open.push(`${k} -> ${res.status}`);
    }
    expect(open).toEqual([]);
  });

  it('les ressources d’un autre utilisateur ne sont pas révélées : 404 (jamais 200) pour un identifiant inconnu', async () => {
    const GET_ONE = ['GET /api/v1/reservations/:id', 'GET /api/v1/payments/:id', 'GET /api/v1/receipts/:paymentId', 'GET /api/v1/incidents/:id', 'GET /api/v1/bookings/:id/messages', 'GET /api/v1/trips/:tripId/bookings'];
    for (const k of GET_ONE) {
      const [method, path] = k.split(' ');
      expect([k, (await call({ method, path }, userAuth)).status]).toEqual([k, 404]);
    }
  });
});
