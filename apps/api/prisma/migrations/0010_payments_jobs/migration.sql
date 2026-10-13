-- Reprise sur échec des remboursements et reversements : compteur de tentatives et bail.
ALTER TABLE "Refund" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lockedUntil" TIMESTAMP(3);

ALTER TABLE "Payout" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lockedUntil" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Refund_status_createdAt_idx" ON "Refund"("status", "createdAt");

-- Une réservation peut avoir plusieurs tentatives de paiement (échec, remboursement, nouvelle demande),
-- mais jamais deux paiements actifs en même temps : double paiement impossible, même avec deux clés différentes.
DROP INDEX "Payment_bookingId_key";
CREATE INDEX "Payment_bookingId_idx" ON "Payment"("bookingId");
CREATE UNIQUE INDEX "Payment_bookingId_active_key" ON "Payment"("bookingId")
  WHERE "status" IN ('PENDING', 'HELD', 'RELEASED', 'DISPUTED');
