-- Date de la connexion par OTP d'origine : les routes d'administration exigent une authentification récente.
ALTER TABLE "AuthSession" ADD COLUMN "authenticatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
UPDATE "AuthSession" SET "authenticatedAt" = "createdAt";
