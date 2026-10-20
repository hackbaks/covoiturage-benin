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
Rôles : VERIFICATION, SUPPORT, SUPER_ADMIN pour A11/A12/A22 ; MODERATION, SUPPORT, SUPER_ADMIN pour A13 ; pagination `take`/`skip` (défaut 20, max 100) et `{ items, total }` partout.
- `GET /admin/documents/pending` (A11) → items `{ id, type, vehicleId|null, plate|null, driverId, driverName, countryId, createdAt, expiresAt|null }`, du plus ancien au plus récent ; filtres `countryId`, `type`.
- `GET /admin/vehicles/blocked` (A12) → items `{ driverId, driverName, driverPhone, vehicleId, plate, reasons: [{ type: DocumentType, state: 'MISSING'|'EXPIRED'|'REJECTED'|'PENDING' }], since: ISO|null }` (véhicules actifs qui ne remplissent pas les pièces exigées de leur pays ; réutiliser `evaluateVehicles`).
- `GET /admin/trips/suspension-cancelled` (A13) → items `{ tripId, cancelledAt, cause, driverId, driverName, originLabel, destinationLabel, departureAt, bookings, replacement: { transferred, refunded, searching, failed } }` ; filtre `outcome` (`failed` = « échecs à reprendre »).
- `GET /admin/dashboard/verification` (A22) → `{ pendingDocuments, blockedDrivers, blockedVehicles, documentsExpiringIn30Days }`.
- `POST /admin/drivers/:id/suspend` (A14) : la réponse existante garde sa forme ; le bilan y expose `{ cancelled, notified, searching, failed: string[], refundedPassengers }`.

## Tests et documentation
- Tests unitaires et d'intégration (`RUN_DB_TESTS=1`) pour chaque ajout, avec contrôle de non-régression des anciennes réponses.
- Mettre à jour `docs/` (PIECES_ET_STATUTS_CONDUCTEUR.md, SUSPENSION_ET_TRAJETS.md, REGLES_FINANCIERES_VERSIONNEES.md, MULTI_PAYS.md, PAIEMENTS.md selon le cas) et la documentation OpenAPI/Swagger existante.
