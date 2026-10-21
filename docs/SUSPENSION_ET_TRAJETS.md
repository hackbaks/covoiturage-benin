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

`POST /admin/drivers/:id/suspension` (alias `POST /admin/drivers/:id/suspend`, nom de la spécification de l'étape 8) renvoie en plus `cancelledTrips`, `notifiedBookings`, `searching` (passagers dont un remplacement est cherché) et `failedTrips` (identifiants des trajets restés publiés). L'étape 8 y ajoute le **bilan sous les noms du contrat M7** : `cancelled`, `notified`, `failed` (mêmes valeurs que `cancelledTrips`, `notifiedBookings`, `failedTrips`) et `refundedPassengers` (passagers **remboursés tout de suite** ; ceux dont un remplacement est cherché le seront plus tard, à défaut). Les champs historiques ne changent pas. Une réactivation ne renvoie aucun de ces champs.

## 4 bis. Cause d'annulation, date et motif de suspension (étape 8, migration `0018`)

| Colonne | Valeurs |
|---|---|
| `Trip.cancelReason`, `Booking.cancelCause` | `DRIVER` (le conducteur annule), `DRIVER_SUSPENDED` (suspension par un administrateur, ou suspension du compte), `DOCUMENT_EXPIRED` (suspension automatique), `ADMIN` (annulation d'un trajet par l'administration). Vide : annulation par le passager, annulation d'avant le suivi, ou clôture automatique d'un trajet jamais démarré. |
| `Trip.cancelledAt` | Instant de l'annulation. |
| `Driver.suspendedAt`, `Driver.suspensionReason` | Début de la suspension en cours et motif saisi par l'administrateur (vide pour la suspension automatique). Une suspension déjà en cours renouvelée garde sa date d'origine ; une réactivation efface les deux. |

- `TripsService.cancel(userId, tripId, { cause })` renseigne ces colonnes (cause `DRIVER` par défaut) ; `cancelUpcomingForDriver(driverId, reason, cause)` passe `DRIVER_SUSPENDED` (administrateur) ou `DOCUMENT_EXPIRED` (expiration). Le **rattrapage quotidien** reprend la cause de la suspension en cours (`Driver.suspendedFor`).
- La notification `TRIP_CANCELLED` porte `cause` dans son `payload`.
- `GET /reservations/:id` (et l'historique) renvoie `cancelCause` ; une nouvelle demande après annulation l'efface.
- `GET /trips` et `GET /trips/history` : chaque trajet porte `cancelReason`, `cancelledAt`, `refundedPassengers` et `refundedXof` (0 pour un trajet non annulé). Les remboursements sont lus dans les remboursements eux-mêmes (motif `TRIP_CANCELLED_BY_DRIVER` ou `REPLACEMENT_REFUND_*`) : ils incluent donc ceux faits plus tard, faute de remplacement. Un passager transféré sur un autre trajet n'est pas compté.
- `GET /drivers/me`, **si le conducteur est suspendu** : `suspendedAt`, `suspensionReason` et `cancelledTrips: { count, refundedPassengers, refundedXof }` (trajets annulés par la suspension en cours, c'est-à-dire annulés pour une cause de suspension depuis `suspendedAt`). Absents sinon.

### File du back-office : trajets annulés par suspension

`GET /admin/trips/suspension-cancelled` (`MODERATION`, `SUPPORT`, `FINANCE`, `SUPER_ADMIN` ; `take`/`skip`, `{ items, total }`), du plus récent au plus ancien :
`{ tripId, cancelledAt, cause, driverId, driverName, originLabel, destinationLabel, departureAt, bookings, replacement: { transferred, refunded, searching, failed } }`.

`bookings` : réservations annulées par la suspension. `replacement` compte les passagers : `transferred` (replacés sur un autre trajet), `refunded` (remboursement en cours ou fait), `searching` (remplacement en recherche), `failed` (**remboursement échoué**, à reprendre par `POST /admin/trips/:tripId/refunds/retry`, voir plus bas). Un passager qui n'avait rien payé n'entre dans aucune catégorie. Filtre `outcome` : `failed` (« échecs à reprendre »), `searching`, `transferred` ou `refunded` (au moins un passager dans cet état).

### Reprise des remboursements en échec

Un remboursement qui échoue est retenté par le règlement (`SettlementService.processRefunds`, toutes les 30 s) tant que `attempts < MAX_SETTLEMENT_ATTEMPTS` (6), avec un délai croissant. Passé ce plafond il reste `FAILED` et n'est plus repris seul : c'est « l'échec à reprendre » de l'écran A13.

`POST /admin/trips/:tripId/refunds/retry` (`MODERATION`, `FINANCE`, `SUPER_ADMIN` ; corps vide ; `:tripId` UUID ; réponse 200) :

- `404` si le trajet n'existe pas ; `409` si `Trip.cancelReason` n'est ni `DRIVER_SUSPENDED` ni `DOCUMENT_EXPIRED` ; `400` si l'identifiant n'est pas un UUID ; `401`/`403` selon la session et le rôle.
- Retient les remboursements **`FAILED`** dus à l'annulation (`CANCELLATION_REFUND_WHERE`) des réservations annulées par la suspension, c'est-à-dire exactement ceux que compte `replacement.failed`. Leur `attempts` et leur `lockedUntil` sont remis à zéro (`SettlementService.requeueFailedRefunds`, un seul `UPDATE … WHERE status = 'FAILED'` : un remboursement devenu `DONE` entre-temps n'est pas touché).
- Traite aussitôt ces paiements (au plus 25 par appel) par `processRefunds`, donc avec le **verrou de ligne** (`FOR UPDATE SKIP LOCKED`) et la **clé d'idempotence** du prestataire (identifiant du remboursement) : un rappel, ou la tâche planifiée qui passe en même temps, ne peut pas verser deux fois. Ce qui dépasse le lot, ou échoue de nouveau, reste dans la file du règlement.
- Réponse `{ requeued, alreadyDone }` : `requeued` = remboursements remis en file (nombre de remboursements, pas de passagers) ; `alreadyDone` = remboursements du trajet déjà versés (`DONE`), jamais repris. Un second appel renvoie `requeued: 0`.
- Audit `TRIP_REFUNDS_RETRIED` (acteur, date, cible `Trip`, `{ requeued, alreadyDone, processed: { done, failed } | null }`). Aucune nouvelle règle de calcul : les montants sont ceux déjà fixés à l'annulation.
- Back-office : bouton « Reprendre les remboursements » sur les lignes de l'écran A13 qui ont des échecs, pour `MODERATION`, `FINANCE` et `SUPER_ADMIN`, avec confirmation indiquant le nombre de passagers concernés.

Tests : `apps/api/test/admin-refund-retry.integration.spec.ts`, `src/admin/admin-refund-retry.service.spec.ts`, `src/payments/settlement-requeue.spec.ts`.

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

## 7. Compléments d'API
La liste `GET /admin/drivers` expose `suspendedAt` et `suspensionReason` ; le filtre `status=SUSPENDED` / `EXPIRED` sépare suspension par un administrateur et suspension automatique pour pièce expirée. Voir `ETAPE8_CONTRATS_API.md`, « Compléments ».
