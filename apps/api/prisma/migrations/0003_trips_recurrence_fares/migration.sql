-- Colonnes nécessaires aux trajets récurrents et au tarif choisi par le conducteur.
-- NB : Prisma ne connaît pas les index GIST (migration 0002) et propose de les supprimer ;
-- ces lignes DROP INDEX générées automatiquement ont été retirées volontairement.

-- AlterTable
ALTER TABLE "RecurringTrip" ADD COLUMN     "fareXof" INTEGER,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "route" geography(LineString,4326),
ADD COLUMN     "suggestedFareXof" INTEGER;

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "fareXof" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "Trip_recurringId_departureAt_key" ON "Trip"("recurringId", "departureAt");
