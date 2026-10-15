-- Connecteurs Mobile Money : TVA et frais figés au débit, évènements opérateur, écarts de rapprochement, numéro de reversement vérifié.
-- Migration rétro-compatible : ajouts seulement.
ALTER TABLE "Payment" ADD COLUMN "commissionVatXof" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Payment" ADD COLUMN "operatorFeeXof" INTEGER;
ALTER TABLE "Payment" ADD COLUMN "providerCheckedAt" TIMESTAMP(3);
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_commissionVat_check" CHECK ("commissionVatXof" >= 0 AND "commissionVatXof" <= "commissionXof");

CREATE TABLE "ProviderEvent" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "eventId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "reference" TEXT NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "processedAt" TIMESTAMP(3),
  "outcome" TEXT,
  CONSTRAINT "ProviderEvent_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ProviderEvent_provider_eventId_key" ON "ProviderEvent"("provider", "eventId");
CREATE INDEX "ProviderEvent_reference_idx" ON "ProviderEvent"("reference");

CREATE TYPE "DiscrepancyStatus" AS ENUM ('OPEN', 'AUTO_HANDLED', 'RESOLVED', 'IGNORED');
CREATE TABLE "ReconciliationDiscrepancy" (
  "id" TEXT NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "paymentId" TEXT,
  "providerRef" TEXT,
  "ledgerXof" INTEGER,
  "providerXof" INTEGER,
  "details" JSONB,
  "status" "DiscrepancyStatus" NOT NULL DEFAULT 'OPEN',
  "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedBy" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "resolutionNote" TEXT,
  CONSTRAINT "ReconciliationDiscrepancy_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReconciliationDiscrepancy_fingerprint_key" ON "ReconciliationDiscrepancy"("fingerprint");
CREATE INDEX "ReconciliationDiscrepancy_status_detectedAt_idx" ON "ReconciliationDiscrepancy"("status", "detectedAt");
CREATE INDEX "ReconciliationDiscrepancy_paymentId_idx" ON "ReconciliationDiscrepancy"("paymentId");

CREATE TABLE "PayoutAccount" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "verifiedAt" TIMESTAMP(3),
  "codeHash" TEXT,
  "codeExpiresAt" TIMESTAMP(3),
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PayoutAccount_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PayoutAccount_userId_key" ON "PayoutAccount"("userId");
ALTER TABLE "PayoutAccount" ADD CONSTRAINT "PayoutAccount_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
