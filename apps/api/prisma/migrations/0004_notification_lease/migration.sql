-- Bail d'envoi des notifications : empêche deux processus d'envoyer la même notification,
-- et sert aussi de délai croissant entre deux tentatives.
ALTER TABLE "Notification" ADD COLUMN "lockedUntil" TIMESTAMP(3);

CREATE INDEX "Notification_status_lockedUntil_idx" ON "Notification"("status", "lockedUntil");
