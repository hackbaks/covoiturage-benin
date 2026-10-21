# Multi-pays : pays, villes, corridors, réglages par pays

Étape 1 de la mise en conformité avec le cahier des charges (sections 1.2, 5.2.B et 6.2). Code : `apps/api/src/countries`.

## 1. Ce qui existe

| Objet | Rôle |
|---|---|
| `Country` | Pays : code ISO, nom, **devise** (ISO 4217), **fuseau** (IANA), état `ACTIVE` ou `INACTIVE`. Le **Bénin** (`BJ`, `XOF`, `Africa/Porto-Novo`) est créé par la migration 0013. |
| `City` | Ville d'un pays, avec ses coordonnées. |
| `Corridor` | Axe de lancement **orienté** (l'aller et le retour sont deux corridors), ouvert ou fermé sans toucher au code. |
| `CountrySetting` | Réglage propre à un pays. Ordre de résolution : **pays**, puis **global** (`Setting`), puis **valeur par défaut du code**. |

Rattachements : `User.countryId`, `Trip.countryId`, `Trip.corridorId`, `Trip.currencyCode`, `Payment.currencyCode`, `RecurringTrip.corridorId`. Tout est rattaché au Bénin par défaut.

## 2. Règles

- Un pays naît **inactif** ; un corridor naît **fermé**. Les ouvrir est une décision motivée (5 à 300 caractères) et auditée.
- Un pays inactif n'accepte plus de publication. On ne peut pas désactiver le dernier pays actif.
- Un corridor ne s'ouvre que si ses deux villes sont ouvertes. Fermer une ville masque ses corridors.
- À la publication, le corridor est **détecté** (le plus proche dont le départ et l'arrivée sont à moins de `corridors.radiusKm`, 15 km par défaut) ou **demandé** (`corridorId`, il doit coller au trajet).
- Réglage `corridors.required` (faux par défaut) : si vrai, un trajet qui ne suit aucun corridor ouvert est refusé (HTTP 422). Un **brouillon** n'est jamais refusé : la règle s'applique à sa publication.
- Les occurrences d'un trajet récurrent s'arrêtent quand son corridor ou son pays est fermé, ou quand le corridor devient obligatoire alors que la règle n'en a pas.
- La devise d'un pays ne change plus dès qu'il a des trajets. Un paiement garde la devise de son trajet. Un transfert de remplacement vers un trajet d'une autre devise est refusé.
- **Devises acceptées : sans décimale seulement** (`XOF`, `XAF`, `GNF`, `RWF`, `KMF`, `DJF`, `BIF`). Les montants sont des entiers (colonnes `…Xof`, nom conservé) ; une devise à décimales exigerait de passer en unités mineures.
- Fuseau : plage silencieuse des notifications, jour du remplacement et heures des trajets récurrents suivent le fuseau du pays (`common/timezone.ts`, sans dépendance, exact aussi pour un pays à heure d'été).

## 3. Routes

| Route | Accès |
|---|---|
| `GET /countries`, `GET /countries/:id/corridors` | Public (pays actifs, corridors ouverts) |
| `GET /countries/:id/fare-policy` | Public. `{ enabled, perKmXof, marginPct, corridorsRequired, currencyCode }` (`corridorsRequired` = réglage `corridors.required`) |
| `GET /countries/:id/document-requirements` | Public. `{ version, driver, vehicle, expiryRequired }` : pièces exigées dans le pays (voir `PIECES_ET_STATUTS_CONDUCTEUR.md`) |
| `GET /admin/countries`, `…/:id/cities`, `…/:id/corridors`, `…/:id/settings` | Tout administrateur |
| `POST /admin/countries`, `PUT /admin/countries/:id`, `POST /admin/countries/:id/status` | Super-administrateur |
| `POST /admin/countries/:id/cities`, `POST /admin/cities/:id/status` | Super-administrateur |
| `POST /admin/countries/:id/corridors`, `POST /admin/corridors/:id/status` | Super-administrateur |
| `PUT` / `DELETE /admin/countries/:id/settings/:key` | Super-administrateur, motif obligatoire |

Chaque écriture est journalisée (`COUNTRY_*`, `CITY_*`, `CORRIDOR_*`, `COUNTRY_SETTING_*`).

`GET /countries` renvoie pour chaque pays ouvert `id`, `isoCode`, `name`, `currencyCode` et `timezone`.

### Pays de l'utilisateur

`GET /me` renvoie `countryId` et `country: { id, isoCode, name, currencyCode }`. `PATCH /me` accepte `countryId` : un pays **ouvert** (sinon 400, « Le service n'est pas ouvert dans ce pays » ou « Pays inconnu »). Le changement **n'est pas rétroactif** : les trajets et réservations existants gardent leur pays et leur devise ; seuls les trajets créés ensuite suivent le nouveau pays.

La devise des résultats de recherche (`GET /search/trips`, `GET /trips/search`, champ `currencyCode`) et du devis (`GET /bookings/quote`) est celle du **trajet**, pas celle de l'utilisateur.

## 4. Réglages lus par pays aujourd'hui

`fare`, `fare.cap`, `limits.tripsPer24h`, `booking.responseHours`, `vehicles.requireVerified`, `payments.enabled`, `corridors.required`, `corridors.radiusKm`.

La commission et le barème d'annulation sont **par pays et versionnés** (voir `REGLES_FINANCIERES_VERSIONNEES.md`). Le délai de reversement reste global.

## 5. Limites connues

- Le pays d'un utilisateur est **toujours le Bénin à l'inscription** : la détection par indicatif téléphonique n'est pas faite. Un administrateur ou un script le change en base.
- Les tâches planifiées (`@Cron`) tournent toujours à l'heure de `Africa/Porto-Novo`.
- Le back-office et l'application mobile ne proposent pas encore d'écran pour les pays et corridors (étape 8). Ils passent par l'API.
- Aucun texte juridique ni règle fiscale propre à un pays n'est fourni : tout reste à faire valider par des professionnels avant d'ouvrir un autre pays.
