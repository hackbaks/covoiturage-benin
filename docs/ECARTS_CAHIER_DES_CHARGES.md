# Écarts avec le cahier des charges final

Suivi de la mise en conformité avec « Cahier des charges final — Application de covoiturage au Bénin » (v1.0). Le projet n'a pas suivi le cahier à la lettre ; ce document dit où, pourquoi, et ce qui reste.
Le volet juridique, financier et d'agrément relève de professionnels : rien ici ne vaut avis juridique.

## Choix assumés qui diffèrent du cahier

| Sujet | Cahier | Projet | Décision |
|---|---|---|---|
| Prix par place | Partage de frais, plafonné par la politique (1.2, 9.3) | Prix libre par défaut | Plafond configurable construit (étape 3), **inactif tant que l'administration ne le configure pas** |
| Ordre paiement / acceptation | Mode manuel : acceptation, puis paiement (3.6) ; ne pas supposer de séquestre | Paiement d'abord, fonds en séquestre | **Conservé.** Exige un agrément ou un montage bancaire à faire valider. |
| Places | Bloquées temporairement dès la demande (4.2) | Consommées à l'acceptation | **Conservé.** Plusieurs passagers peuvent payer la dernière place ; le second est remboursé. |
| Interface | PWA responsive (section 8) | Application mobile Expo ; web = back-office et site public | **Conservé.** Pas de PWA. |
| Droits | Tables rôles et permissions (5.2.A) | 5 rôles d'administration (énumération) | **Conservé.** |
| Statuts du conducteur | Statut stocké (5.5) | Statut **calculé** à partir de l'état stocké (une seule source de vérité) | Équivalent côté API ; non filtrable directement en base |
| Connexion | Téléphone et/ou e-mail, mot de passe (3.1) | Téléphone et code SMS uniquement | Non traité |
| Modification d'un trajet réservé | Notifier et recueillir l'accord (3.4) | Prix, itinéraire et horaire figés dès une réservation acceptée | Plus strict, conservé |

## Avancement des étapes

| Étape | Sujet | État |
|---|---|---|
| 1 | Multi-pays : pays, villes, corridors, devise, fuseau, réglages par pays | **Fait** (voir `MULTI_PAYS.md`) |
| 2 | Versionnement de la commission et de l'annulation, instantané par réservation | **Fait** (voir `REGLES_FINANCIERES_VERSIONNEES.md`) |
| 3 | Plafond de prix configurable | **Fait**, inactif par défaut (voir `PLAFOND_DE_PRIX.md`) |
| 4 | Mode de réservation par trajet (défaut du conducteur) | **Fait** (voir `MODE_DE_RESERVATION.md`) |
| 5 | Statuts conducteur du cahier ; carte grise et assurance obligatoires (**blocage immédiat**) | **Fait** (voir `PIECES_ET_STATUTS_CONDUCTEUR.md`) |
| 6 | Suspension : annulation des trajets futurs | **Fait** (voir `SUSPENSION_ET_TRAJETS.md`) |
| 7 | Webhooks du prestataire, interrogation du statut, rapprochement | À faire |
| 8 | Back-office, application mobile, documentation | À faire |

## Non retenu pour l'instant

Grand livre en partie double ; schéma outbox ; historique de statut des trajets ; référence publique de réservation ; tickets de support distincts des incidents ; connexion par e-mail et mot de passe ; tables de permissions.
