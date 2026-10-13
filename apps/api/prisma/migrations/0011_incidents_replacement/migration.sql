-- E-mail facultatif (canal e-mail des notifications), gel de fonds par un incident, suivi des remplacements.
ALTER TABLE "User" ADD COLUMN "email" TEXT;
ALTER TABLE "Report" ADD COLUMN "paymentFrozen" BOOLEAN NOT NULL DEFAULT false;

CREATE TYPE "ReplacementStatus" AS ENUM ('SEARCHING', 'OFFERED', 'TRANSFERRED', 'REFUNDED');

CREATE TABLE "ReplacementCase" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "tripId" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" "ReplacementStatus" NOT NULL DEFAULT 'SEARCHING',
  "outcome" TEXT,
  "newBookingId" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolvedAt" TIMESTAMP(3),
  CONSTRAINT "ReplacementCase_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ReplacementCase_bookingId_key" ON "ReplacementCase"("bookingId");
CREATE INDEX "ReplacementCase_status_createdAt_idx" ON "ReplacementCase"("status", "createdAt");
ALTER TABLE "ReplacementCase" ADD CONSTRAINT "ReplacementCase_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;
