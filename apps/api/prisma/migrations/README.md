# Migrations

- `prisma migrate deploy` applique les migrations (production, CI, développement).
- Les index GIST et les contraintes `CHECK` (migration `0002`) ne sont pas décrits dans `schema.prisma`.
  Une migration générée par `prisma migrate diff` propose donc de **supprimer** ces index :
  retirer systématiquement les lignes `DROP INDEX "*_gist"` avant de committer.
- Un test d'intégration (`test/db.integration.spec.ts`) vérifie que ces index existent.
