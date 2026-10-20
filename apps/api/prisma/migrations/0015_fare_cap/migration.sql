-- Étape 3 du chantier cahier des charges : plafond de prix configurable (1.2, 9.3).
-- Plafond propre à un corridor ; le plafond par kilomètre est un réglage de pays (`fare.cap`), inactif tant qu'il n'est pas configuré.

-- AlterTable
ALTER TABLE "Corridor" ADD COLUMN "maxFareXof" INTEGER;
ALTER TABLE "Corridor" ADD CONSTRAINT "Corridor_maxFareXof_nonneg" CHECK ("maxFareXof" IS NULL OR "maxFareXof" >= 0);

-- Distance de l'itinéraire figée à la création : le plafond de prix se calcule toujours sur la même distance
-- (création, modification, publication d'un brouillon, occurrences d'un trajet récurrent). Vide pour les trajets
-- d'avant : on retombe alors sur la longueur du tracé enregistré.
ALTER TABLE "Trip" ADD COLUMN "distanceM" INTEGER;
ALTER TABLE "RecurringTrip" ADD COLUMN "distanceM" INTEGER;
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_distanceM_nonneg" CHECK ("distanceM" IS NULL OR "distanceM" >= 0);
ALTER TABLE "RecurringTrip" ADD CONSTRAINT "RecurringTrip_distanceM_nonneg" CHECK ("distanceM" IS NULL OR "distanceM" >= 0);
