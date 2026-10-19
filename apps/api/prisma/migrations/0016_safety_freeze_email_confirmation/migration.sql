-- Constats de la revue de sécurité : demande de gel, confirmation de l'e-mail de notification, quota d'itinéraires.

-- Gel de paiement : demande à valider par l'équipe et date du gel automatique (plafonds par auteur et par conducteur).
ALTER TABLE "Report" ADD COLUMN "paymentFreezeRequested" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Report" ADD COLUMN "autoFrozenAt" TIMESTAMP(3);

-- Confirmation de l'adresse e-mail de notification (condensé de l'adresse, jamais l'adresse en clair).
CREATE TABLE "NotificationEmail" (
    "userId" TEXT NOT NULL,
    "emailHash" TEXT NOT NULL,
    "codeHash" TEXT,
    "expiresAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "sentAt" TIMESTAMP(3),
    "verifiedAt" TIMESTAMP(3),
    CONSTRAINT "NotificationEmail_pkey" PRIMARY KEY ("userId")
);
ALTER TABLE "NotificationEmail" ADD CONSTRAINT "NotificationEmail_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Quota quotidien d'appels d'itinéraire (facturés) par utilisateur.
CREATE TABLE "MapRouteUsage" (
    "userId" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "MapRouteUsage_pkey" PRIMARY KEY ("userId","day")
);
