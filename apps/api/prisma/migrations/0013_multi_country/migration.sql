-- Étape 1 du chantier cahier des charges : modèle multi-pays (pays, villes, corridors, réglages par pays).
-- Les colonnes `…Xof` gardent leur nom : elles portent l'unité entière de la devise (le franc CFA n'a pas de décimale).

-- CreateEnum
CREATE TYPE "ActivationStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateTable
CREATE TABLE "Country" (
    "id" TEXT NOT NULL,
    "isoCode" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "currencyCode" TEXT NOT NULL,
    "timezone" TEXT NOT NULL,
    "status" "ActivationStatus" NOT NULL DEFAULT 'INACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Country_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "City" (
    "id" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "status" "ActivationStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "City_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Corridor" (
    "id" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "originCityId" TEXT NOT NULL,
    "destinationCityId" TEXT NOT NULL,
    "status" "ActivationStatus" NOT NULL DEFAULT 'INACTIVE',
    "displayOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Corridor_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CountrySetting" (
    "countryId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CountrySetting_pkey" PRIMARY KEY ("countryId","key")
);

-- Pays de départ : le Bénin (actif), rattaché par défaut à tous les trajets, utilisateurs et paiements existants.
INSERT INTO "Country" ("id","isoCode","name","currencyCode","timezone","status","updatedAt")
VALUES ('00000000-0000-4000-8000-000000000229','BJ','Bénin','XOF','Africa/Porto-Novo','ACTIVE', now());

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "currencyCode" TEXT NOT NULL DEFAULT 'XOF';

-- AlterTable
ALTER TABLE "RecurringTrip" ADD COLUMN "corridorId" TEXT;

-- AlterTable
ALTER TABLE "Trip" ADD COLUMN     "corridorId" TEXT,
ADD COLUMN     "countryId" TEXT NOT NULL DEFAULT '00000000-0000-4000-8000-000000000229',
ADD COLUMN     "currencyCode" TEXT NOT NULL DEFAULT 'XOF';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "countryId" TEXT NOT NULL DEFAULT '00000000-0000-4000-8000-000000000229';

-- CreateIndex
CREATE UNIQUE INDEX "Country_isoCode_key" ON "Country"("isoCode");

-- CreateIndex
CREATE UNIQUE INDEX "City_countryId_slug_key" ON "City"("countryId", "slug");

-- CreateIndex
CREATE INDEX "Corridor_countryId_status_idx" ON "Corridor"("countryId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Corridor_originCityId_destinationCityId_key" ON "Corridor"("originCityId", "destinationCityId");

-- CreateIndex
CREATE INDEX "Trip_countryId_status_departureAt_idx" ON "Trip"("countryId", "status", "departureAt");

-- CreateIndex
CREATE INDEX "Trip_corridorId_idx" ON "Trip"("corridorId");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RecurringTrip" ADD CONSTRAINT "RecurringTrip_corridorId_fkey" FOREIGN KEY ("corridorId") REFERENCES "Corridor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_corridorId_fkey" FOREIGN KEY ("corridorId") REFERENCES "Corridor"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "City" ADD CONSTRAINT "City_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Corridor" ADD CONSTRAINT "Corridor_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Corridor" ADD CONSTRAINT "Corridor_originCityId_fkey" FOREIGN KEY ("originCityId") REFERENCES "City"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Corridor" ADD CONSTRAINT "Corridor_destinationCityId_fkey" FOREIGN KEY ("destinationCityId") REFERENCES "City"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CountrySetting" ADD CONSTRAINT "CountrySetting_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Garde-fous de forme : codes ISO en majuscules, devise sur 3 lettres.
ALTER TABLE "Country" ADD CONSTRAINT "Country_isoCode_format" CHECK ("isoCode" ~ '^[A-Z]{2}$');
ALTER TABLE "Country" ADD CONSTRAINT "Country_currencyCode_format" CHECK ("currencyCode" ~ '^[A-Z]{3}$');
ALTER TABLE "Trip" ADD CONSTRAINT "Trip_currencyCode_format" CHECK ("currencyCode" ~ '^[A-Z]{3}$');
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_currencyCode_format" CHECK ("currencyCode" ~ '^[A-Z]{3}$');
ALTER TABLE "Corridor" ADD CONSTRAINT "Corridor_distinct_cities" CHECK ("originCityId" <> "destinationCityId");
