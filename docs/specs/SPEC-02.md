# SPEC-02 — Vérification de l'identité des utilisateurs

Branche `feat/spec-02-identite`. Statuts : conforme-testé, partiel, hors de portée.

| Point | Statut | Preuve | Reste à faire |
|---|---|---|---|
| 2.1 Pièces : carte nationale, passeport, autre | conforme-testé | `identity.rules.spec.ts` ; `app/identity.tsx` (puces de type) ; test mobile « identité » (`features-account.test.tsx`) | Contrôle de validité de la pièce : humain (administrateur) |
| 2.2 Dépôt, validation/rejet par un administrateur | conforme-testé | `test/identity.integration.spec.ts` (dossier unique en concurrence, décisions concurrentes, motif obligatoire) | Validation automatisée : non prévue |
| 2.2 Notification du résultat | conforme-testé | `identity.integration.spec.ts` « notifie la personne… » ; `templates.spec.ts` ; `features-lib.test.ts` (route de notification) | — |
| 2.3 Quatre statuts | conforme-testé | `identity.integration.spec.ts` ; `labels.ts` côté mobile | — |
| 2.3 Statut sur le profil public | partiel (choix) | Le public ne voit que le badge `{verified}` (test « statut détaillé réservé… ») ; badge dans annonce et recherche (test « le badge apparaît… ») | Les statuts en attente/rejeté ne sont pas publics, par prudence : à confirmer |
| Badge pour le conducteur sur les passagers | conforme-testé | nouveau test « le conducteur voit le badge Vérifié de chaque passager » (`bookings.forTrip`) | Affichage mobile de ce badge dans la liste des demandes : non fait |
| 2.4 Stockage hors base | conforme-testé | clé de stockage seule en base ; jamais exposée (test « file d'attente… sans clé de stockage ») | — |
| 2.4 Chiffrement au repos | partiel | `storage.service.spec.ts` : l'envoi présigné impose `x-amz-server-side-encryption: AES256` (champ et condition de politique) | Relève du bucket : activer le chiffrement par défaut ou une clé KMS, interdire l'accès public ; non vérifiable ici (pas de MinIO/S3) |
| 2.4 Accès restreint : propriétaire et administrateur | conforme-testé | lien admin audité (`documentUrl`) ; nouveau `GET /identity/me/document` + test « le propriétaire lit son propre document… » ; un tiers n'obtient rien | Pas d'écran mobile pour relire sa pièce |
| 2.4 Conservation limitée, purge des rejetés | conforme-testé | `retention.identity.spec.ts`, `retention.integration.spec.ts`, délai `identity.rejectedPurgeDays` | Durée légale (APDP) à faire fixer par un professionnel |
| Écran mobile de dépôt et de suivi | conforme-testé | `features-account.test.tsx` (dépôt, vérifié, rejeté) | Non éprouvé sur téléphone |
| Page admin | conforme-testé | `components.test.tsx` (file d'identité), pages `apps/admin/src/app/(app)/identity` | Non éprouvé dans un navigateur |

## Changements
- `storage.service.ts` : chiffrement serveur AES256 exigé à l'envoi.
- `identity.service.ts` / `identity.controller.ts` : `GET /identity/me/document` (lien de 60 s, audité).
- `bookings.service.ts` : `forTrip` renvoie `passenger.identityVerified` (et plus `identityStatus`).

## Limites
Aucun avis juridique : les durées de conservation et la base légale APDP ne sont pas validées. Le chiffrement effectif dépend de la configuration du bucket.
