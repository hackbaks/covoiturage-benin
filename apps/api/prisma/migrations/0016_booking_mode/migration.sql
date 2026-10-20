-- Étape 4 du chantier cahier des charges : mode de réservation (automatique ou manuel) porté par le trajet (3.6, 5.2.B, 5.2.C).
-- La préférence du conducteur (UserPreference.autoAccept) devient la valeur par défaut des nouveaux trajets.

CREATE TYPE "BookingMode" AS ENUM ('AUTOMATIC', 'MANUAL');

ALTER TABLE "Trip" ADD COLUMN "bookingMode" "BookingMode" NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "RecurringTrip" ADD COLUMN "bookingMode" "BookingMode" NOT NULL DEFAULT 'MANUAL';
ALTER TABLE "Booking" ADD COLUMN "bookingModeSnapshot" "BookingMode";

-- Les trajets et règles existants gardent exactement leur comportement actuel : automatiques si le conducteur
-- avait activé l'acceptation automatique, manuels sinon.
UPDATE "Trip" t SET "bookingMode" = 'AUTOMATIC'
FROM "UserPreference" p WHERE p."userId" = t."driverId" AND p."autoAccept";
UPDATE "RecurringTrip" r SET "bookingMode" = 'AUTOMATIC'
FROM "UserPreference" p WHERE p."userId" = r."driverId" AND p."autoAccept";
