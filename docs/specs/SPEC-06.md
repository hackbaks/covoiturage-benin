# SPEC-06 : Publication libre des trajets par les conducteurs

Preuves : `apps/api/test/trips-publication.integration.spec.ts` (T1), `apps/api/test/trips-spec06.integration.spec.ts` (T2), `apps/api/test/trips-features.http.integration.spec.ts` (HTTP), `apps/api/src/trips/trip-rules.spec.ts`, `trip-archive.job.spec.ts`.

| Point | Statut | Preuve | Reste à faire |
|---|---|---|---|
| 6.1 Champs obligatoires (départ, destination, date/heure, places, prix, véhicule) | Conforme, testé | DTO `CreateTripDto` ; T2 « publication directe… champs obligatoires » ; T2 « véhicule qui n'est pas celui du conducteur » ; T2 « prix 0 accepté, négatif refusé » | — |
| 6.2 Étapes, description, préférences facultatives | Conforme, testé | T1 « enregistre préférences et étapes libres » ; T2 (champs vides : notes, préférences et étapes nuls) | — |
| 6.3 Véhicule actif, publication immédiate ou brouillon | Conforme, testé | T1 « refuse un véhicule inactif » ; T1 « brouillon… puis visible une fois publié » | — |
| 6.3 « Planification pour une date future » | Conforme (départ futur, jusqu'à 90 jours ; le brouillon sert de planification) | T1 « brouillon accepte des validations souples » | Pas de publication différée automatique d'un brouillon à une date choisie |
| 6.3 Statuts Actif, Complet, Annulé, Réalisé, Archivé | Conforme, testé | `trip-rules.spec.ts` ; T2 « statuts Actif, Complet, Annulé » ; T1 « archive à la main un trajet terminé » | « Complet » est un champ calculé (`full`), non un statut stocké |
| 6.4 Visible dans la recherche, visibilité configurable | Conforme, testé | T1 « durée de visibilité configurable » ; T2 (visible aussitôt) | — |
| 6.4 Archivage automatique | Conforme, testé | T1 « archivage automatique : seulement au-delà du délai configurable » ; `trip-archive.job.spec.ts` | — |
| 6.5 Modification tant qu'aucune réservation acceptée | Corrigé et testé | T1 « fige prix, étapes et détour… » ; T2 « date non déplaçable au-delà de 90 jours » (défaut trouvé : la date d'un trajet publié pouvait être déplacée sans limite) ; T2 « trajet annulé ou archivé non modifiable, autre conducteur refusé » | Le véhicule, le départ et l'arrivée ne sont pas modifiables (supprimer et recréer) |
| 6.5 Suppression sans réservation | Conforme, testé | T1 « supprime un trajet sans réservation… » ; T2 (autre conducteur refusé) | — |
| 6.5 Annulation avec réservations | Conforme (voir SPEC-09) | `TripsService.cancel`, tests de remplacement/annulation | Traité par la spécification 9 |
| API `POST/GET/PUT/DELETE /trips`, `GET /trips`, `/publish`, `/archive` | Conforme, testé | HTTP : « brouillon, publication, modification (PUT), liste, historique… » | — |
| Mobile : création, modification, liste (à venir, passés, brouillons) | Conforme, testé | `apps/mobile/__tests__/features-screens-misc.test.tsx` (TripNew, TripEdit), `features-account.test.tsx` (DriverTrips) | — |
| Admin : liste de tous les trajets | Conforme | `apps/admin/src/app/(app)/trips/page.tsx`, `GET /admin/trips` | Pas de test de page dédié relu |

## Validation (FEATURES.md)
- Publier avec toutes les infos : T2 « publication directe… ».
- Visible immédiatement dans la recherche : T2 (même test).
- Champs facultatifs vides : T2 (même test).
- Modification avant réservation : T1 « enregistre préférences… », « fige prix… ».
- Archivage automatique : T1 « archivage automatique… ».

## Limites
Le plafonnement des brouillons et les limites de débit de `POST /trips` relèvent d'un autre chantier. Aucune validation sur appareil réel du mobile.
