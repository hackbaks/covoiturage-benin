-- Étape 5 du chantier cahier des charges : statuts du conducteur et pièces obligatoires du véhicule (3.2, 3.3, 6.1).

CREATE TYPE "DriverSuspensionCause" AS ENUM ('ADMIN', 'DOCUMENT_EXPIRED');

ALTER TABLE "Driver" ADD COLUMN "suspendedFor" "DriverSuspensionCause";
ALTER TABLE "Driver" ADD COLUMN "verifiedPolicyVersion" INTEGER;
ALTER TABLE "Driver" ADD CONSTRAINT "Driver_suspension_cause_check" CHECK ("suspendedFor" IS NULL OR "suspended");

-- Cause des suspensions déjà en cours : automatique si le journal en garde la trace, sinon administrateur.
UPDATE "Driver" d SET "suspendedFor" = CASE
  WHEN EXISTS (SELECT 1 FROM "AuditLog" a WHERE a."targetType" = 'Driver' AND a."targetId" = d."userId"
               AND a."action" = 'DRIVER_AUTO_SUSPENDED_EXPIRED_DOCUMENT') THEN 'DOCUMENT_EXPIRED'::"DriverSuspensionCause"
  ELSE 'ADMIN'::"DriverSuspensionCause" END
WHERE d."suspended";

-- Les conducteurs déjà approuvés l'ont été selon la première version de la politique de vérification.
UPDATE "Driver" SET "verifiedPolicyVersion" = 1 WHERE "verificationStatus" = 'VERIFIED';

-- Un véhicule déjà vérifié a été approuvé après examen de ses justificatifs (l'administrateur les consultait avec lui) :
-- ces justificatifs, restés « en attente » faute d'étape dédiée, sont repris comme vérifiés. Sans cela, le blocage
-- immédiat des véhicules sans pièces vérifiées frapperait aussi des véhicules déjà examinés.
UPDATE "DriverDocument" dd SET "status" = 'VERIFIED'
FROM "Vehicle" v
WHERE dd."vehicleId" = v."id" AND v."verification" = 'VERIFIED' AND dd."status" IN ('SUBMITTED', 'UNDER_REVIEW');
