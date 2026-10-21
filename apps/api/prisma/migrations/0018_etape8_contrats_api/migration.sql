-- Étape 8 : cause des annulations de trajets, début et motif des suspensions de conducteurs (migration additive).

CREATE TYPE "CancelCause" AS ENUM ('DRIVER', 'DRIVER_SUSPENDED', 'DOCUMENT_EXPIRED', 'ADMIN');

ALTER TABLE "Trip" ADD COLUMN "cancelReason" "CancelCause";
ALTER TABLE "Trip" ADD COLUMN "cancelledAt" TIMESTAMP(3);
ALTER TABLE "Booking" ADD COLUMN "cancelCause" "CancelCause";
ALTER TABLE "Driver" ADD COLUMN "suspendedAt" TIMESTAMP(3);
ALTER TABLE "Driver" ADD COLUMN "suspensionReason" TEXT;

-- Trajets déjà annulés. La cause n'est connue que si le journal en garde la trace (annulation par l'administration) ;
-- pour tous les autres (conducteur, suspension, clôture automatique) elle reste vide plutôt que devinée.
UPDATE "Trip" t SET "cancelReason" = 'ADMIN', "cancelledAt" = a."createdAt"
FROM (
  SELECT "targetId", MIN("createdAt") AS "createdAt" FROM "AuditLog"
  WHERE "action" = 'TRIP_CANCELLED_BY_ADMIN' AND "targetType" = 'Trip' GROUP BY "targetId"
) a
WHERE a."targetId" = t."id";

-- Date d'annulation : un trajet annulé n'est plus modifié ensuite, sa dernière mise à jour est donc celle de l'annulation.
UPDATE "Trip" SET "cancelledAt" = "updatedAt" WHERE "status" = 'CANCELLED' AND "cancelledAt" IS NULL;

-- Réservations annulées par le conducteur sur un trajet annulé par l'administration.
UPDATE "Booking" b SET "cancelCause" = 'ADMIN'
FROM "Trip" t
WHERE t."id" = b."tripId" AND t."cancelReason" = 'ADMIN' AND b."status" = 'CANCELLED' AND b."cancelledBy" = 'DRIVER';

-- Suspensions en cours : date (et motif saisi) de la dernière décision enregistrée dans le journal, sinon vide.
UPDATE "Driver" d SET
  "suspendedAt" = s."createdAt",
  "suspensionReason" = CASE WHEN s."action" = 'DRIVER_SUSPENDED' THEN NULLIF(BTRIM(s."metadata"->>'reason'), '') END
FROM (
  SELECT DISTINCT ON ("targetId") "targetId", "action", "createdAt", "metadata"
  FROM "AuditLog"
  WHERE "targetType" = 'Driver' AND "action" IN ('DRIVER_SUSPENDED', 'DRIVER_AUTO_SUSPENDED_EXPIRED_DOCUMENT')
  ORDER BY "targetId", "createdAt" DESC
) s
WHERE d."suspended" AND s."targetId" = d."userId";

ALTER TABLE "Driver" ADD CONSTRAINT "Driver_suspension_dates_check" CHECK ("suspended" OR ("suspendedAt" IS NULL AND "suspensionReason" IS NULL));

-- Files de l'administration (trajets annulés par suspension).
CREATE INDEX "Trip_cancelReason_cancelledAt_idx" ON "Trip"("cancelReason", "cancelledAt");
