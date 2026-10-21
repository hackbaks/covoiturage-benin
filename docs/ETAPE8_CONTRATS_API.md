# Étape 8 — contrats d'API à ajouter

Écarts relevés par les écrans mobiles de l'étape 8 (C1 à C8, B1 à B12) et besoins des écrans du back-office et du site. Chaque section dit **ce que l'API doit renvoyer** ; l'implémentation vérifie d'abord ce qui existe déjà (ne rien dupliquer) et ne casse aucun contrat actuel : on **ajoute** des champs et des routes, on n'en retire ni n'en renomme aucun.

Conventions : français pour les messages ; montants en entier (unité mineure de la devise, FCFA sans décimale) ; dates ISO 8601 ; erreurs au format actuel de l'API ; toute nouvelle route a son DTO validé, ses rôles, son test.

## M1 — Profil : pays et mode de réservation par défaut (mobile C4, B7)
- `GET /me` ajoute `countryId`, `country: { id, isoCode, name, currencyCode }` et `autoAccept: boolean` (`UserPreference.autoAccept`, faux par défaut).
- `PATCH /me` accepte en plus `countryId` (UUID d'un pays **ouvert** ; sinon 400 avec un message clair) et `autoAccept` (booléen). Aucun autre champ ne change.
- Le changement de pays n'est pas rétroactif : trajets et réservations existants gardent leur pays et leur devise.

## M2 — Politique de prix du pays (mobile B7, site D1/D5)
- `GET /countries/:id/fare-policy` ajoute `corridorsRequired: boolean` (réglage `corridors.required`) et `currencyCode`.
- `GET /countries` expose déjà les pays ouverts ; vérifier qu'il renvoie `currencyCode` et `timezone`.

## M3 — Pièces exigées avant candidature (mobile B12, site D4)
- `GET /countries/:id/document-requirements` (public) et `GET /drivers/requirements` (authentifié, pays de l'utilisateur) renvoient `{ version, driver: DocumentType[], vehicle: DocumentType[], expiryRequired: DocumentType[] }` (réglage `drivers.documents`, repli sur les valeurs par défaut).

## M4 — Règles d'annulation figées d'une réservation (mobile C1)
- `GET /reservations/:id` ajoute `cancellationPolicy: { version: number, tiers: [{ minHours, maxHours|null, refundPercent }], hoursBeforeDeparture: number, refundIfCancelledNowXof: number | null }` lue depuis la version **figée** de la réservation (`cancellationVersionId`), jamais depuis la version en vigueur. `refundIfCancelledNowXof` est calculé par la même fonction que l'annulation réelle (aucune seconde règle de calcul). Pour une réservation sans paiement retenu : `null`.
- Montrer aussi `commissionVersion: number` (numéro de la version figée), pour l'affichage « règles appliquées ».

## M5 — Cause d'annulation, suspension et remboursements (mobile C2, B5, B6 ; back-office A13/A14)
- Colonnes (migration 0018, additive) : `Trip.cancelReason` (`DRIVER` | `DRIVER_SUSPENDED` | `DOCUMENT_EXPIRED` | `ADMIN`, nullable), `Trip.cancelledAt`, `Booking.cancelCause` (même énumération, nullable), `Driver.suspendedAt`, `Driver.suspensionReason` (texte libre saisi par l'administrateur, nullable).
- `cancel()` renseigne ces colonnes ; `cancelUpcomingForDriver` passe la cause (`DRIVER_SUSPENDED` pour une suspension par un administrateur, `DOCUMENT_EXPIRED` pour l'expiration automatique) ; `setSuspended` enregistre `suspendedAt` et le motif.
- `GET /trips` et `GET /trips/history` (conducteur) ajoutent par trajet annulé : `cancelReason`, `cancelledAt`, `refundedPassengers`, `refundedXof`.
- `GET /reservations/:id` ajoute `cancelCause`.
- `GET /drivers/me` ajoute `suspendedAt`, `suspensionReason` (seulement si suspendu) et `cancelledTrips: { count, refundedPassengers, refundedXof }` (trajets annulés par la suspension en cours).
- La notification `TRIP_CANCELLED` porte `cause` dans son `payload`.

## M6 — Devise dans la recherche et le devis (mobile C6, C7)
- Chaque résultat de `GET /search/trips` ajoute `currencyCode`. `GET /bookings/quote` ajoute `currencyCode`.

## M7 — Back-office : files et compteurs
Rôles : VERIFICATION, SUPPORT, SUPER_ADMIN pour A11/A12/A22 ; MODERATION, SUPPORT, FINANCE, SUPER_ADMIN pour A13 ; pagination `take`/`skip` (défaut 20, max 100) et `{ items, total }` partout.
- `GET /admin/documents/pending` (A11) → items `{ id, type, vehicleId|null, plate|null, driverId, driverName, countryId, createdAt, expiresAt|null }`, du plus ancien au plus récent ; filtres `countryId`, `type`.
- `GET /admin/vehicles/blocked` (A12) → items `{ driverId, driverName, driverPhone, vehicleId, plate, reasons: [{ type: DocumentType, state: 'MISSING'|'EXPIRED'|'REJECTED'|'PENDING' }], since: ISO|null }` (véhicules actifs qui ne remplissent pas les pièces exigées de leur pays ; réutiliser `evaluateVehicles`).
- `GET /admin/trips/suspension-cancelled` (A13) → items `{ tripId, cancelledAt, cause, driverId, driverName, originLabel, destinationLabel, departureAt, bookings, replacement: { transferred, refunded, searching, failed } }` ; filtre `outcome` (`failed` = « échecs à reprendre »).
- `GET /admin/dashboard/verification` (A22) → `{ pendingDocuments, blockedDrivers, blockedVehicles, documentsExpiringIn30Days }`.
- `POST /admin/trips/:tripId/refunds/retry` (A13, ajout) → `{ requeued, alreadyDone }`. Rôles MODERATION, FINANCE, SUPER_ADMIN ; corps vide ; 404 trajet inconnu, 409 trajet non annulé par suspension (`cancelReason` ∉ `DRIVER_SUSPENDED`, `DOCUMENT_EXPIRED`). Remet à zéro `attempts` et `lockedUntil` des seuls remboursements `FAILED` du trajet puis les traite aussitôt (verrou de ligne et clé d'idempotence du règlement inchangés) ; un `DONE` n'est jamais repris. Audit `TRIP_REFUNDS_RETRIED`. Détail : `SUSPENSION_ET_TRAJETS.md`.
- `POST /admin/drivers/:id/suspend` (A14) : la réponse existante garde sa forme ; le bilan y expose `{ cancelled, notified, searching, failed: string[], refundedPassengers }`.

## Tests et documentation
- Tests unitaires et d'intégration (`RUN_DB_TESTS=1`) pour chaque ajout, avec contrôle de non-régression des anciennes réponses.
- Mettre à jour `docs/` (PIECES_ET_STATUTS_CONDUCTEUR.md, SUSPENSION_ET_TRAJETS.md, REGLES_FINANCIERES_VERSIONNEES.md, MULTI_PAYS.md, PAIEMENTS.md selon le cas) et la documentation OpenAPI/Swagger existante.

## État de l'implémentation (API)

Tout M1 à M7 est en place (migration `0018_etape8_contrats_api`, additive). Points où l'implémentation précise ou s'écarte de la lettre de la spécification :

- **M2 / M6** : `GET /countries` renvoyait déjà `currencyCode` et `timezone`, et `GET /bookings/quote` déjà `currencyCode` ; seuls `fare-policy` et la recherche ont été complétés.
- **M4** : `refundIfCancelledNowXof` est aussi `null` pour le **conducteur** (il voit les paliers, pas le montant que toucherait le passager) et quand l'annulation n'est plus possible (trajet démarré, réservation terminée). `hoursBeforeDeparture` est la valeur brute utilisée par le barème (peut être négative).
- **M5** : `Booking.cancelCause` n'est renseigné que pour une annulation côté conducteur ou administration (`NULL` pour l'annulation par le passager). Annulation d'un trajet isolé par le conducteur sur une seule réservation : `DRIVER`. La suspension du **compte** d'un utilisateur annule ses trajets avec la cause `DRIVER_SUSPENDED`. `suspendedAt`, `suspensionReason` et `cancelledTrips` de `GET /drivers/me` sont **absents** quand le conducteur n'est pas suspendu. `refundedPassengers` ne compte que les passagers remboursés **sur le moment** dans le bilan de la suspension (les remboursements après recherche de remplacement apparaissent ensuite dans `cancelledTrips` et dans les trajets).
- **M7 / `POST /admin/drivers/:id/suspend`** : la route historique `…/suspension` est conservée, `…/suspend` en est un alias. Le bilan est exposé **à la racine de la réponse** (`cancelled`, `notified`, `searching`, `failed: string[]`, `refundedPassengers`) en plus des anciens champs (`cancelledTrips`, `notifiedBookings`, `failedTrips`).
- **M7 / A12** : `driverPhone` est **masqué** (règle du back-office : le numéro complet ne sort que par `reveal-phone`, avec motif). Seuls les conducteurs approuvés et non suspendus sont examinés (les autres n'ont pas fini leur dossier).
- **M7 / A13** : `replacement.failed` compte les passagers dont le **remboursement a échoué** (statut `FAILED`). Reprise : `POST /admin/trips/:tripId/refunds/retry` (voir ci-dessous). Les autres issues du filtre `outcome` : `searching`, `transferred`, `refunded`.
- **Rétro-remplissage de la migration** : `Trip.cancelledAt` = dernière mise à jour des trajets déjà annulés ; `cancelReason` / `cancelCause` = `ADMIN` seulement si le journal d'audit en garde la trace, sinon `NULL` (cause inconnue) ; `Driver.suspendedAt` et `suspensionReason` = dernière suspension du journal, sinon `NULL`.

## Compléments (écrans du back-office et du site)

Ajouts purement additifs (aucun champ ni route retiré ou renommé). Tests : `apps/api/test/etape8-complements.integration.spec.ts` (HTTP + base) et `src/countries/corridor-label.spec.ts`.

1. **`GET /payments/:id`** ajoute, à la racine **et** dans `booking` : `commissionVersion` et `cancellationVersion` (numéros des versions **figées** de la réservation ; pour une réservation d'avant le versionnement, la version en vigueur à sa création ; `0` = valeur par défaut du code) et `bookingModeSnapshot` (`AUTOMATIC` | `MANUAL` | `null` pour une réservation d'avant le champ). Visibilité inchangée (payeur, conducteur, finance/support).
2. **`GET /admin/trips`** : chaque trajet ajoute `bookingMode`, `currencyCode`, `distanceM` (`null` si inconnue), `corridorId` et `corridor: { id, label } | null`. `label` = « Ville d'origine → Ville de destination ». **`GET /admin/trips/:id`** : `corridor: { id, label } | null` (en plus de `corridorId`, déjà présent).
3. **`GET /cancellation-policy`** et **`GET /commissions/config`** ajoutent `effectiveFrom` (ISO) : date d'effet de la version en vigueur (une version programmée dans le futur n'est pas comptée). `1970-01-01T00:00:00.000Z` quand aucune version n'existe (version `0`, valeur du code).
4. **`GET /admin/drivers`** : chaque conducteur ajoute `suspendedAt` et `suspensionReason` (`null` s'il n'est pas suspendu). Le filtre `status` accepte en plus les statuts du cahier `DRAFT | PENDING_REVIEW | APPROVED | REJECTED | SUSPENDED | EXPIRED` (même calcul que `driverStatusOf` ; `AdminDriversService.statusWhere` en est le miroir en base, vérifié par test). Les valeurs historiques (`SUBMITTED`, `UNDER_REVIEW`, `VERIFIED`, `TO_COMPLETE`) filtrent comme avant. Toute autre valeur : 400.
5. **`POST /admin/countries/:id/document-requirements/preview`** (SUPER_ADMIN, réponse 200, **aucune écriture**) : corps `{ driver: DocumentType[], vehicle: DocumentType[], expiryRequired: DocumentType[] }` (mêmes types et contraintes que le réglage `drivers.documents`, sans `version`) → `{ blockedDrivers, blockedVehicles }`. Population examinée : conducteurs approuvés (`VERIFIED`), non suspendus, utilisateur actif, du pays. `blockedDrivers` = ceux publiables avec la politique actuelle (`evaluateEligibility` + `evaluateVehicles` + `withVehicles`, exactement la règle de la publication) et qui ne le seraient plus ; `blockedVehicles` = véhicules actifs en règle aujourd'hui et qui ne le seraient plus (`vehicleDocumentProblems` via `evaluateVehicles`). Un conducteur déjà bloqué, suspendu ou non approuvé n'est pas compté.
6. **`GET /admin/countries/:id/settings/effective`** (tout administrateur) → `{ countryId, effective: { [clé]: { value, default, origin } } }` pour `fare.cap`, `corridors.required`, `corridors.radiusKm`, `limits.tripsPer24h`, `booking.responseHours`, `drivers.documents`. `origin` : `country` (réglage propre au pays), `global` (réglage global), `default` (valeur du code, = `default`). `GET /admin/countries/:id/settings` reste un **tableau** des seuls réglages propres au pays (un tableau ne peut pas porter de clé `effective`) ; chaque ligne y ajoute `origin: "country"` et `default` (valeur par défaut du serveur de la clé, `null` pour une clé hors des six).

### Devise et filtre `cancelReason` (écrans mobiles)

Ajouts purement additifs (aucun champ ni route retiré ou renommé). Tests : `apps/api/test/mobile-currency.integration.spec.ts` (HTTP + base) et `apps/api/src/trips/trip-list-query.spec.ts`.

7. **`GET /reservations/:id`** et **`GET /reservations/history`** : la réservation ajoute `currencyCode` **à sa racine** et dans son résumé `trip` (`trip.currencyCode`) ; c'est la devise du trajet (ex. `"XOF"`). Forme : `{ …, currencyCode: "XOF", trip: { id, originLabel, destinationLabel, departureAt, status, fareXof, currencyCode: "XOF" }, … }`.
8. **`GET /receipts/:paymentId`** (alias `GET /payments/:paymentId/receipt`, ajouté : la route historique est conservée) ajoute `currencyCode` (devise du paiement) et `commissionVersion` : numéro de la version de commission **figée** par la réservation (même règle que `GET /payments/:id` ; pour une réservation d'avant le versionnement, la version en vigueur à sa création ; `0` = valeur par défaut du code). Visibilité inchangée.
9. **`GET /trips/search-alternatives/:bookingId`** : chaque élément de `offers` ajoute `currencyCode` (devise du trajet proposé), à côté de `offerId`, `tripId`, `expiresAt`, `trip`, `driver`, `payment`.
10. **`POST /payments/process`** : `PaymentOutcome` ajoute `currencyCode` (`{ paymentId, bookingId, status, bookingStatus, amounts, currencyCode, method, payerPhoneMasked, failureReason }`), y compris pour le rejeu idempotent d'une réponse enregistrée **après** ce changement. Les réponses idempotentes enregistrées **avant** ne contiennent pas le champ : le client doit tolérer son absence et se rabattre sur `currencyCode` de la réservation.
11. **`GET /trips`** (liste du conducteur, et aussi `GET /trips/history`) accepte `cancelReason` : une ou plusieurs causes parmi `DRIVER | DRIVER_SUSPENDED | DOCUMENT_EXPIRED | ADMIN`, séparées par des virgules (`?cancelReason=DRIVER,ADMIN`) ou en paramètre répété (`?cancelReason=DRIVER&cancelReason=ADMIN`), combinées par OU et avec les autres filtres (`status`, `scope`, `from`, `to`) ; `total` suit le filtre. Valeur inconnue, mal casée (`driver`), vide (`cancelReason=`, `,`) ou plus de 10 causes : 400. Les trajets annulés sans cause connue (rétro-remplissage, `cancelReason` = `null`) ne sont retournés par aucun filtre `cancelReason`. Sans le paramètre, la réponse est inchangée.
