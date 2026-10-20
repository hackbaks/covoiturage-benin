# Suspension d'un conducteur et trajets à venir

Étape 6 de la mise en conformité avec le cahier des charges (3.2 : « une suspension doit empêcher les nouvelles publications et déclencher une analyse des trajets futurs »). Décision retenue : **annulation automatique**, passagers prévenus et remboursés.
Code : `TripsService.cancelUpcomingForDriver` (`apps/api/src/trips/trips.service.ts`).

## 1. Ce qui déclenche l'annulation

| Cause | Déclencheur |
|---|---|
| Suspension d'un **conducteur** par un administrateur | `POST /admin/drivers/:id/suspension` |
| Suspension **automatique** pour pièce personnelle expirée | Tâche quotidienne (`DocumentExpiryService`) |
| Suspension d'un **utilisateur** (compte) | `POST /admin/users/:id/suspension` — même traitement qu'un conducteur suspendu |
| **Rattrapage** quotidien | Tout trajet encore publié d'un conducteur suspendu (annulation qui a échoué, ou conducteur suspendu avant cette règle) |

## 2. Ce qui se passe

Pour chaque trajet **publié et pas encore parti** du conducteur :

- le trajet est annulé ;
- chaque réservation active est annulée **par le conducteur** (sans pénalité) et le passager est notifié (`TRIP_CANCELLED`) ;
- un passager **accepté** et payé : ses fonds restent en séquestre le temps de lui proposer un **trajet de remplacement** (même mécanisme que l'annulation par le conducteur, raison `DRIVER_UNAVAILABLE`) ; s'il n'en trouve pas ou ne répond pas, il est **remboursé intégralement** ;
- une demande **en attente de décision** et payée : remboursée en totalité tout de suite ;
- une demande **jamais payée** : fermée ;
- le conducteur reçoit `DRIVER_TRIPS_CANCELLED` (nombre de trajets annulés) ;
- l'audit consigne le bilan : trajets annulés, réservations notifiées, recherches de remplacement, trajets en échec.

**Jamais touchés** : un trajet **en cours** ou **terminé**, un **brouillon**, les trajets d'un autre conducteur.
Une **réactivation ne ressuscite pas** les trajets annulés : le conducteur publie de nouveau (si ses pièces sont en règle).

## 3. Garde-fous

- **Plus aucune nouvelle réservation** sur le trajet d'un conducteur suspendu, ou dont le compte est suspendu, même si l'annulation de ses trajets est en cours ou a échoué (HTTP 409). Un dossier simplement « en examen » (nouveau document déposé) ne ferme pas ses trajets.
- **Une erreur sur un trajet n'arrête pas les autres** : il est listé dans `failedTrips` (réponse et audit) et repris par le rattrapage quotidien.
- **Rejouable sans danger** : seul un trajet encore publié est annulé ; une seconde suspension n'annule rien de plus, ne double aucun remboursement ni notification.

## 4. Réponse de la suspension

`POST /admin/drivers/:id/suspension` renvoie en plus `cancelledTrips`, `notifiedBookings`, `searching` (passagers dont un remplacement est cherché) et `failedTrips`. Une réactivation ne renvoie pas ces champs.

## 5. Avant de déployer

Le rattrapage quotidien annulera au premier passage les trajets publiés des conducteurs **déjà suspendus**. Pour mesurer ce que cela représente :

```sql
SELECT count(DISTINCT t."driverId") AS conducteurs, count(*) AS trajets,
       (SELECT count(*) FROM "Booking" b JOIN "Trip" t2 ON t2.id = b."tripId" JOIN "Driver" d2 ON d2."userId" = t2."driverId"
         WHERE d2.suspended AND t2.status = 'SCHEDULED' AND b.status IN ('AWAITING_PAYMENT','PENDING','ACCEPTED')) AS reservations
FROM "Trip" t JOIN "Driver" d ON d."userId" = t."driverId"
WHERE d.suspended AND t.status = 'SCHEDULED';
```

## 6. Limites connues

- Le **rejet** ou la demande de compléments sur le dossier d'un conducteur déjà approuvé n'annule pas ses trajets (seule la suspension le fait).
- Une pièce de **véhicule** expirée ou refusée bloque ce véhicule pour les nouvelles publications mais n'annule pas les trajets déjà publiés avec lui.
- Un trajet **en cours** d'un conducteur suspendu n'est pas interrompu (sécurité des passagers à bord) ; la modération le traite.
- Le délai de recherche de remplacement et l'offre aux passagers suivent les réglages existants (`replacement.*`).
