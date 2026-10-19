-- Durcissement sécurité : famille de sessions (détection du rejeu d'un refresh token) et plafonds de demandes OTP par adresse IP.
-- Migration rétro-compatible : ajouts seulement.
ALTER TABLE "AuthSession" ADD COLUMN "familyId" TEXT;
UPDATE "AuthSession" SET "familyId" = "id" WHERE "familyId" IS NULL;
CREATE INDEX "AuthSession_familyId_idx" ON "AuthSession"("familyId");

ALTER TABLE "OtpRequest" ADD COLUMN "requestIp" TEXT;
CREATE INDEX "OtpRequest_requestIp_createdAt_idx" ON "OtpRequest"("requestIp", "createdAt");
CREATE INDEX "OtpRequest_createdAt_idx" ON "OtpRequest"("createdAt");
