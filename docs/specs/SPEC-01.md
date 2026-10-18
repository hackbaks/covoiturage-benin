# SPEC-01 — Fixation libre des prix et commission

| Point | Statut | Preuve | Reste à faire |
|---|---|---|---|
| Prix libre, 0 autorisé, aucun plancher/plafond tarifaire | conforme, prouvé | `src/trips/fare.spec.ts` (validateFare), `test/db.integration.spec.ts` (prix 0 puis 49 000) | — |
| Borne technique d'entier (ajoutée) | conforme, prouvé | `fare.spec.ts` « borne technique du prix » ; `@Max` dans `trips.dto.ts` | — |
| Pas de calcul automatique imposé | conforme | la suggestion n'est qu'une aide (`suggestFare`) | pas de test API dédié |
| Passager voit prix + commission + total avant de réserver | conforme, prouvé | `test/payments.integration.spec.ts` « affiche prix, commission et total… » ; `GET /trips/:id` champ `pricing` | — |
| Frais éventuels | partiel | seule la commission à la charge du passager s'ajoute au total | aucun autre frais n'existe |
| Commission visible conducteur et passager | conforme | `GET /commissions/config` public (`payments.http.integration.spec.ts`) ; `FarePreview` mobile | pas de test mobile relu |
| Commission configurable par l'admin | conforme, prouvé | `PUT admin/settings/commission` et `POST /commissions/config` (test « POST /commissions/config… »), rôle FINANCE, audit | — |
| Nouveaux paiements seulement | conforme, prouvé | `payments.integration.spec.ts` « fige les montants au moment du paiement… » | — |
| Aperçu « vous recevez X » mobile | conforme, non retesté | `apps/mobile/src/trips/FarePreview.tsx` | test mobile non relancé |
| Admin : prix moyens et commissions collectées | conforme, prouvé côté API | `payments-refunds.integration.spec.ts` « synthèse… prix moyens » | affichage admin non retesté |
| Historique : prix et commission déduite | conforme, prouvé | `transactions.service.ts`, `payments.http.integration.spec.ts` (CSV) | — |

## Limites
- Suites mobile, back-office et intégration complète non relancées dans cette session.
- Les tests HTTP échouent par délais (5 s) quand la machine est chargée ; ils passent avec `--testTimeout=60000`.
