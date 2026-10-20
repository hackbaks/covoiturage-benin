-- Étape 2 du chantier cahier des charges : commission et politique d'annulation versionnées (RM-008, REC-025).
-- Chaque réservation fige la version qu'elle a acceptée ; une modification crée une nouvelle version.

-- CreateTable
CREATE TABLE "CommissionPolicyVersion" (
    "id" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "mode" TEXT NOT NULL,
    "value" DOUBLE PRECISION NOT NULL,
    "chargedTo" TEXT NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CommissionPolicyVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CancellationPolicyVersion" (
    "id" TEXT NOT NULL,
    "countryId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "tiers" JSONB NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL,
    "createdBy" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CancellationPolicyVersion_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "Booking" ADD COLUMN "commissionVersionId" TEXT,
ADD COLUMN "cancellationVersionId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "CommissionPolicyVersion_countryId_version_key" ON "CommissionPolicyVersion"("countryId", "version");
CREATE INDEX "CommissionPolicyVersion_countryId_effectiveFrom_idx" ON "CommissionPolicyVersion"("countryId", "effectiveFrom");
CREATE UNIQUE INDEX "CancellationPolicyVersion_countryId_version_key" ON "CancellationPolicyVersion"("countryId", "version");
CREATE INDEX "CancellationPolicyVersion_countryId_effectiveFrom_idx" ON "CancellationPolicyVersion"("countryId", "effectiveFrom");

-- AddForeignKey
ALTER TABLE "CommissionPolicyVersion" ADD CONSTRAINT "CommissionPolicyVersion_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CancellationPolicyVersion" ADD CONSTRAINT "CancellationPolicyVersion_countryId_fkey" FOREIGN KEY ("countryId") REFERENCES "Country"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_commissionVersionId_fkey" FOREIGN KEY ("commissionVersionId") REFERENCES "CommissionPolicyVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_cancellationVersionId_fkey" FOREIGN KEY ("cancellationVersionId") REFERENCES "CancellationPolicyVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Garde-fous de forme (mêmes bornes que validateCommissionPolicy / validateCancellationPolicy).
ALTER TABLE "CommissionPolicyVersion" ADD CONSTRAINT "CommissionPolicyVersion_check" CHECK (
  "version" >= 1 AND "mode" IN ('PERCENT','FIXED') AND "chargedTo" IN ('DRIVER','PASSENGER') AND "value" >= 0
  AND ("mode" <> 'PERCENT' OR "value" <= 50) AND ("mode" <> 'FIXED' OR "value" = floor("value")));
ALTER TABLE "CancellationPolicyVersion" ADD CONSTRAINT "CancellationPolicyVersion_check" CHECK (
  "version" >= 1 AND jsonb_typeof("tiers") = 'array' AND jsonb_array_length("tiers") >= 1);

-- Écriture seule : une version publiée ne change ni ne disparaît (l'historique prouve les conditions acceptées).
CREATE TRIGGER "CommissionPolicyVersion_append_only" BEFORE UPDATE OR DELETE ON "CommissionPolicyVersion"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();
CREATE TRIGGER "CancellationPolicyVersion_append_only" BEFORE UPDATE OR DELETE ON "CancellationPolicyVersion"
  FOR EACH ROW EXECUTE FUNCTION forbid_mutation();

-- Version 1 de chaque pays : reprise des réglages globaux existants (table Setting), sinon valeurs par défaut du code.
-- Elle prend effet « depuis toujours » pour que toute réservation passée y soit rattachée.
INSERT INTO "CommissionPolicyVersion" ("id","countryId","version","mode","value","chargedTo","effectiveFrom","reason")
SELECT gen_random_uuid()::text, c."id", 1,
  COALESCE(s."value"->>'mode', 'PERCENT'),
  COALESCE((s."value"->>'value')::double precision, 10),
  COALESCE(s."value"->>'chargedTo', 'DRIVER'),
  TIMESTAMP '1970-01-01', 'Version initiale (reprise des réglages existants)'
FROM "Country" c LEFT JOIN "Setting" s ON s."key" = 'commission';

INSERT INTO "CancellationPolicyVersion" ("id","countryId","version","tiers","effectiveFrom","reason")
SELECT gen_random_uuid()::text, c."id", 1,
  CASE WHEN jsonb_typeof(s."value"->'tiers') = 'array' AND jsonb_array_length(s."value"->'tiers') > 0
       THEN s."value"->'tiers'
       ELSE '[{"minHours":24,"penaltyPct":0},{"minHours":2,"penaltyPct":10},{"minHours":0,"penaltyPct":50}]'::jsonb END,
  TIMESTAMP '1970-01-01', 'Version initiale (reprise des réglages existants)'
FROM "Country" c LEFT JOIN "Setting" s ON s."key" = 'cancellation';

-- Les réservations existantes sont rattachées à la version 1 de leur pays.
UPDATE "Booking" b SET "commissionVersionId" = v."id"
FROM "Trip" t, "CommissionPolicyVersion" v
WHERE t."id" = b."tripId" AND v."countryId" = t."countryId" AND v."version" = 1;
UPDATE "Booking" b SET "cancellationVersionId" = v."id"
FROM "Trip" t, "CancellationPolicyVersion" v
WHERE t."id" = b."tripId" AND v."countryId" = t."countryId" AND v."version" = 1;

-- Les anciens réglages globaux sont désormais portés par les versions : on les retire pour éviter toute double source.
DELETE FROM "Setting" WHERE "key" IN ('commission', 'cancellation');
