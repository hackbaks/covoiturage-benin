-- Durcissement des paiements : carence du compte de reversement, prix figé à la réservation,
-- empreinte de la demande de paiement, grand livre et journal protégés contre un vidage complet.
ALTER TABLE "PayoutAccount" ADD COLUMN "holdUntil" TIMESTAMP(3);
ALTER TABLE "Booking" ADD COLUMN "fareXofAtBooking" INTEGER;
ALTER TABLE "Payment" ADD COLUMN "requestFingerprint" TEXT;

CREATE OR REPLACE FUNCTION forbid_truncate() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'La table % est en ajout seul : vidage interdit', TG_TABLE_NAME;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER "LedgerEntry_no_truncate" BEFORE TRUNCATE ON "LedgerEntry"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_truncate();
CREATE TRIGGER "AuditLog_no_truncate" BEFORE TRUNCATE ON "AuditLog"
  FOR EACH STATEMENT EXECUTE FUNCTION forbid_truncate();
