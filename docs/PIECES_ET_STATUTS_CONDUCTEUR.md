# Pièces obligatoires et statuts du conducteur

Étape 5 de la mise en conformité avec le cahier des charges (3.2 validation du conducteur, 3.3 véhicules, 6.1, 5.5). Code : `apps/api/src/drivers/` (`document-requirements.ts`, `driver-status.ts`, `eligibility.ts`), `vehicles/admin-vehicles.service.ts`, migration `0017`.
Le volet juridique relève de professionnels : la liste des pièces exigées est un réglage, à valider avec le dossier de gestion (assurance, conformité).

## 1. Blocage immédiat

**Un véhicule dont les pièces exigées ne sont pas en règle ne peut plus servir à publier.** Décision de reprise : blocage immédiat, sans délai de grâce.

| Opération | Effet |
|---|---|
| Publier un trajet, publier un brouillon | Refusé (HTTP 403, `reasons` détaille chaque pièce) |
| Créer un trajet récurrent | Refusé |
| Occurrences d'un trajet récurrent existant | Plus aucune nouvelle occurrence tant que la pièce manque |
| Enregistrer un brouillon | Permis (le contrôle a lieu à la publication) |
| **Trajets déjà publiés** | **Jamais touchés** : ils restent visibles et réservables |

### Pièces exigées par défaut

| Pièce | Où | Règles |
|---|---|---|
| Pièce d'identité, permis de conduire | Conducteur | Comme avant : non refusées, non expirées |
| **Carte grise** | **Chaque véhicule utilisé** | Rattachée à ce véhicule, **vérifiée**, non refusée, non expirée |
| **Attestation d'assurance** | **Chaque véhicule utilisé** | Idem, avec **date d'expiration obligatoire** |

Une pièce n'est « en règle » que si elle est rattachée au bon véhicule et **vérifiée par un agent** : une pièce déposée mais pas encore examinée bloque (« en attente de vérification »). Plusieurs pièces du même type : la meilleure compte, un renouvellement remplace donc l'ancienne.

Un conducteur est éligible s'il l'est lui-même **et** qu'au moins un de ses véhicules actifs est en règle. Le défaut d'un second véhicule ne bloque pas celui qui est en règle, mais publier avec lui est refusé.

## 2. Réglage par pays : `drivers.documents`

```json
{ "version": 1,
  "driver": ["ID_CARD", "DRIVING_LICENSE"],
  "vehicle": ["VEHICLE_REGISTRATION", "INSURANCE"],
  "expiryRequired": ["INSURANCE"] }
```

- `PUT /admin/countries/:id/settings/drivers.documents` (super-administrateur, motif obligatoire, audité).
- Types admis : `driver` parmi `ID_CARD`, `DRIVING_LICENSE`, `PASSPORT`, `OTHER` (au moins un) ; `vehicle` parmi `VEHICLE_REGISTRATION`, `INSURANCE`, `TECHNICAL_INSPECTION`, `OTHER` (liste vide permise) ; pas de doublon.
- `version` identifie la politique : **à incrémenter à chaque changement d'exigences**. Elle est enregistrée à l'approbation d'un conducteur (`Driver.verifiedPolicyVersion`), pour savoir selon quelles règles il a été approuvé.
- `GET /drivers/me` renvoie `requiredDocuments` (la politique en vigueur) pour que l'application affiche ce qu'il faut déposer.

### Lire les pièces exigées avant de candidater

| Route | Accès | Réponse |
|---|---|---|
| `GET /countries/:id/document-requirements` | Public | `{ version, driver: DocumentType[], vehicle: DocumentType[], expiryRequired: DocumentType[] }` |
| `GET /drivers/requirements` | Connecté (pays de l'utilisateur) | idem |

Même source que `requiredDocuments` de `GET /drivers/me` (réglage `drivers.documents`, repli sur les valeurs par défaut) : seuls ces quatre champs sont publiés.

## 3. Revue par les agents de vérification

- **Approuver un véhicule** (`POST /vehicles/:id/verify`) exige désormais toutes ses pièces exigées (présentes, non refusées, non expirées, datées si requis) ; les pièces encore « en attente » sont **vérifiées par la même décision**. Un refus ne touche pas aux pièces.
- **Décision pièce par pièce** : `POST /admin/vehicles/:id/documents/:documentId/review` `{ decision: VERIFIED | REJECTED | TO_COMPLETE, note?, expiresAt? }` (rôle VERIFICATION). Utile pour une assurance renouvelée après l'approbation du véhicule. Motif obligatoire hors validation ; `expiresAt` permet à l'agent de corriger la date lue sur la pièce. Le conducteur est notifié (`DOCUMENT_VERIFIED` / `DOCUMENT_REJECTED`), l'action est auditée, et deux décisions simultanées ne s'appliquent pas toutes les deux.
- **Approuver un conducteur** (`POST /admin/drivers/:id/review`) ne dépend que de ses pièces **personnelles** : un conducteur peut être approuvé avant que ses véhicules le soient.

## 4. Statuts du conducteur

Les statuts du cahier sont **calculés** à partir de l'état stocké (une seule source de vérité : le statut ne peut pas diverger de ce qui autorise réellement la publication). Exposés par `GET /drivers/me` et par la liste / le détail administrateur (`status`, `complementsRequested`).

| Statut | Quand |
|---|---|
| `DRAFT` | Mode conducteur activé, aucune pièce personnelle déposée |
| `PENDING_REVIEW` | Pièces déposées ou en cours d'examen ; `complementsRequested: true` si un agent a demandé des compléments |
| `APPROVED` | Dossier vérifié, non suspendu |
| `REJECTED` | Dossier refusé |
| `SUSPENDED` | Suspendu par un administrateur (`suspendedFor: ADMIN`) |
| `EXPIRED` | Suspendu automatiquement car une pièce personnelle obligatoire a expiré (`suspendedFor: DOCUMENT_EXPIRED`) |

La suspension prime sur le statut du dossier. La cause (`Driver.suspendedFor`) est enregistrée par la suspension automatique et par l'administrateur, et effacée à la réactivation ou à l'approbation.
`GET /drivers/me` détaille aussi l'éligibilité véhicule par véhicule (`eligibility.vehicles[]` : `publishable`, `reasons`).

## 5. Avertir les conducteurs bloqués

La tâche quotidienne (3 h, heure du Bénin) envoie un rappel `VEHICLE_DOCUMENTS_REQUIRED` aux conducteurs **approuvés et non suspendus** dont un véhicule actif n'est pas en règle : **une notification par véhicule et par semaine**, avec la liste précise des pièces, jusqu'à régularisation. La première exécution après le déploiement prévient donc tous les conducteurs concernés.
L'expiration d'une pièce de **véhicule** ne suspend pas le conducteur (seule celle d'une pièce personnelle le fait) : elle bloque ce véhicule, et déclenche le même rappel.

## 6. Avant de déployer : mesurer l'impact

Le blocage est immédiat. Cette requête compte les conducteurs approuvés qui ne pourront plus publier au déploiement (aucun véhicule actif avec carte grise **et** assurance vérifiées, assurance datée et non expirée) :

```sql
SELECT count(*) AS conducteurs_bloques FROM "Driver" d
WHERE d."verificationStatus" = 'VERIFIED' AND NOT d.suspended
  AND NOT EXISTS (
    SELECT 1 FROM "Vehicle" v WHERE v."driverId" = d."userId" AND v.active
      AND EXISTS (SELECT 1 FROM "DriverDocument" r WHERE r."vehicleId" = v.id AND r.type = 'VEHICLE_REGISTRATION'
                  AND r.status = 'VERIFIED' AND (r."expiresAt" IS NULL OR r."expiresAt" > now()))
      AND EXISTS (SELECT 1 FROM "DriverDocument" i WHERE i."vehicleId" = v.id AND i.type = 'INSURANCE'
                  AND i.status = 'VERIFIED' AND i."expiresAt" > now()));
```

À prévoir avec l'équipe : la file de **vérification** va recevoir les pièces de tous ces conducteurs. Prévenir les conducteurs avant le déploiement est préférable à compter sur le seul rappel automatique.

## 7. Migrations `0017` et `0018`

**`0018`** (additive, étape 8) : `Driver.suspendedAt`, `Driver.suspensionReason` (voir `SUSPENSION_ET_TRAJETS.md`).

**`0017`** :

- Cause des suspensions déjà en cours : `DOCUMENT_EXPIRED` si le journal garde la trace de la suspension automatique, sinon `ADMIN`.
- `verifiedPolicyVersion = 1` pour les conducteurs déjà approuvés.
- **Pièces des véhicules déjà vérifiés** : reprises comme vérifiées. Ces véhicules avaient été approuvés par un agent qui consultait leurs justificatifs (détail du véhicule), mais les pièces étaient restées « en attente » faute d'étape dédiée. Sans cette reprise, le blocage frapperait aussi des véhicules déjà examinés. **Ce que cela suppose** : que l'examen a bien eu lieu à l'approbation du véhicule. Les pièces des véhicules encore en attente restent en attente.

## 7 bis. Files et compteurs du back-office (étape 8, migration `0018`)

Pagination `take` / `skip` (20 par défaut, 100 au plus), réponse `{ items, total }`. Accès : `VERIFICATION`, `SUPPORT`, `SUPER_ADMIN`.

| Route | Contenu |
|---|---|
| `GET /admin/documents/pending` | Pièces `SUBMITTED` ou `UNDER_REVIEW`, de la plus ancienne à la plus récente : `{ id, type, vehicleId, plate, driverId, driverName, countryId, createdAt, expiresAt }`. Filtres `countryId`, `type`. |
| `GET /admin/vehicles/blocked` | Véhicules **actifs** de conducteurs approuvés, non suspendus, dont les pièces exigées ne sont pas en règle : `{ driverId, driverName, driverPhone, vehicleId, plate, reasons: [{ type, state }], since }`. `state` : `MISSING`, `EXPIRED`, `REJECTED` ou `PENDING` (une pièce sans date d'expiration exigée compte comme `MISSING`). `since` : le plus ancien des défauts en cours (échéance de la pièce expirée, dépôt de la pièce en attente ou refusée, ajout du véhicule pour une pièce manquante). Du plus ancien blocage au plus récent. |
| `GET /admin/dashboard/verification` | `{ pendingDocuments, blockedDrivers, blockedVehicles, documentsExpiringIn30Days }`. `blockedDrivers` : conducteurs dont **tous** les véhicules actifs sont bloqués (ils ne peuvent plus publier). |

La règle de blocage est **la même** que celle de la publication : `vehicleDocumentProblems` (`drivers/document-requirements.ts`) produit les défauts structurés, dont `vehicleDocumentIssues` tire les messages en français. Le numéro de téléphone est **masqué** comme partout dans le back-office (le numéro complet reste réservé à `POST /admin/users/:id/reveal-phone`, avec motif). La liste des véhicules bloqués est calculée en mémoire à chaque appel (parcours des conducteurs approuvés par lots de 200) : suffisant pour des centaines de conducteurs, à indexer au-delà.

`GET /drivers/me` expose en plus, **seulement pour un conducteur suspendu**, `suspendedAt`, `suspensionReason` et `cancelledTrips` (voir `SUSPENSION_ET_TRAJETS.md`).

## 8. Limites connues

- Les statuts sont calculés, pas stockés : on ne peut pas filtrer la liste administrateur par statut directement en base (le filtre actuel porte sur l'état du dossier).
- La suspension automatique à l'expiration vise la pièce d'identité et le permis : la liste configurable `driver` s'applique à la publication et à l'approbation, mais pas encore à cette suspension.
- Une pièce de véhicule qui expire ne suspend pas le conducteur et n'annule pas ses trajets futurs ; la suspension d'un conducteur annule en revanche ses trajets à venir (voir `SUSPENSION_ET_TRAJETS.md`).
- L'application mobile et le back-office n'ont pas encore d'écran pour déposer les pièces d'un véhicule, voir les statuts ni passer les décisions pièce par pièce (étape 8) : l'API les fournit.
- Aucun contrôle automatique de l'authenticité d'une pièce : la vérification est humaine.

## 9. Compléments d'API (écrans du back-office)

- `GET /admin/drivers` : `suspendedAt`, `suspensionReason`, et filtre `status` sur les statuts du cahier (§ 4), en plus des statuts de vérification historiques. `REJECTED` s'entend au sens du cahier (refusé et non suspendu).
- **Aperçu de blocage** `POST /admin/countries/:id/document-requirements/preview` (SUPER_ADMIN, sans effet de bord) : donne `{ blockedDrivers, blockedVehicles }` pour une politique hypothétique, avec les règles de la publication (§ 6 : mesurer l'impact avant de déployer). Détail : `ETAPE8_CONTRATS_API.md`, « Compléments ».
- `GET /admin/countries/:id/settings/effective` : valeur effective, valeur par défaut et origine (`country` | `global` | `default`) de `drivers.documents` et des autres réglages de pays.
