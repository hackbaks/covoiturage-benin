# SPEC-03 — Identification et vérification des véhicules

Statuts : C+T = conforme et prouvé par un test ; C = conforme, non testé.
Cette revue s'est limitée à la lecture du code ; seule la suite `vehicles.integration` a été exécutée (14 tests verts). Les tests unitaires, mobile et back-office n'ont pas été relancés.

| Point | Statut | Preuve | Reste à faire |
|---|---|---|---|
| 3.1 Marque, modèle, couleur, plaque, photos | C+T | `vehicles.service.ts`, `vehicles.integration.spec.ts` (création, plaque normalisée, photos max 5) | — |
| 3.2 Justificatifs (carte grise, assurance, contrôle technique) | C | `VEHICLE_DOCUMENT_TYPES`, `GET /vehicles/:id/verification`, `admin/vehicles/:id` | test dédié non relu |
| 3.3 Vérification admin (Vérifié / En attente) | C+T | tests « approbation et refus concurrents », « la plaque est immuable… » | — |
| 3.4 Informations, badge et photos sur l'annonce | C+T (mobile) | `features-booking.test.tsx` (« Véhicule vérifié »), `PhotoGallery` dans `TripDetailBlocks.tsx` | — |
| Trajets récurrents refusent un véhicule inactif | C+T (corrigé) | « un trajet récurrent refuse un véhicule désactivé » ; « la génération quotidienne ignore une règle dont le véhicule a été désactivé » | — |
| Informations immuables, piste d'audit | C+T | audit `VEHICLE_CREATED/UPDATED/VERIFIED`, plaque figée après vérification | pas de table d'historique : l'audit consigne les changements |
| Page admin de vérification | C | `apps/admin/src/app/(app)/vehicles` | non relue ni testée dans cette passe |

Corrigé : `RecurringTripsService.create` appelle `assertVehicleActive` ; `generateAll` saute les règles dont le véhicule est inactif (ou non vérifié si `vehicles.requireVerified`).

Limites : photos d'un véhicule vérifié, numéros en clair et auto-approbation relèvent d'une autre branche ; stockage simulé en test.
