-- Notes internes de l equipe dans le fil d un incident (invisibles de l auteur).
ALTER TABLE "ReportMessage" ADD COLUMN "internal" BOOLEAN NOT NULL DEFAULT false;
