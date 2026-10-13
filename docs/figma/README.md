# Prompts Figma Make — Covoiturage Bénin

Version améliorée et adaptée du prompt d'origine. Au lieu d'un seul texte de 29 sections, quatre prompts à passer **dans l'ordre**, chacun validé avant le suivant.

| Ordre | Fichier | Rôle |
|---|---|---|
| 1 | [00-prompt-maitre.md](00-prompt-maitre.md) | Produit, décisions, design system exact, composants, ton, accessibilité, mouvement, données. Ne construit que les **fondations**. |
| 2 | [01-mobile.md](01-mobile.md) | Application mobile en 4 lots d'écrans. |
| 3 | [02-web-public.md](02-web-public.md) | Site public (1440 / 768 / 390). |
| 4 | [03-back-office.md](03-back-office.md) | Back-office. |

## Utilisation

1. Dans Figma (siège **Full** requis pour écrire), créer un fichier Make et coller **00**. Contrôler la liste de contrôle fournie par Make.
2. Coller 01, lot par lot (« suite » après chaque lot), puis 02, puis 03.
3. Me donner le lien du fichier : je lis la sortie (`get_design_context`) et je vérifie la conformité au design system (couleurs, polices, rayons, états, textes interdits), puis je liste les écarts à corriger.

## Ce qui a changé par rapport à votre prompt

| Sujet | Avant | Maintenant | Pourquoi |
|---|---|---|---|
| Palette | `#FAF9F6`, `#2B55D4` | Flexoki clair : `#FFFCF0`, `#205EA6` + statuts | Design system unique déjà livré dans `packages/design-system` |
| Typographie | Inter | Geist (titres) + JetBrains Mono (corps) ; Geist pour les longs textes | Idem |
| Rayons | 10 à 20 px | 0 / 2 / 4 / 6 / 8 px, aucune ombre par défaut | Idem (référence Omarchy) |
| Mode sombre | non précisé | Absent | Décision de fusion, à confirmer |
| Navigation mobile | Explorer / Mes trajets / Messages / Notifications / Profil | **Accueil / Réservations / Conduire / Profil** | C'est l'application réelle ; chat et notifications y sont rattachés |
| Paiement | « réservation sans paiement » flou | Aucun paiement, participation réglée directement, jamais de bouton « Payer » | Décision du pilote |
| Aller-retour | présent | Retiré | Non pris en charge par l'API |
| Textes légaux | absents | Écrans d'acceptation versionnée + « Version provisoire » | Fonction déjà développée |
| Conducteur | « vérification » générique | Statuts, 5 types de document, expiration, motifs | Correspond à l'API |
| Urgence | générique | Texte obligatoire : l'équipe ne peut pas intervenir sur place ; position facultative ; numéros à valider | Choix juridique et de sécurité |
| Matching | score | Score **indicatif** avec 2 à 4 raisons, sans critère sensible | Décision d'explicabilité |
| Connexion | OTP | OTP `+229`, format 10 chiffres, états d'erreur, code de démonstration | Précision |
| Back-office | pages génériques | Pages et rôles réels (SUPER_ADMIN, SUPPORT, VERIFICATION, MODERATION, FINANCE), motifs obligatoires, journal d'audit | Correspond à l'admin |
| Mouvement | scroll Elena Voss partout | Révélation **seulement** sur le site public éditorial, valeurs exactes (480 ms, 18 px, 18 %, 55 ms) | Règle du design system |
| Sortie technique | « stack cible » | React + TS, variables CSS, composants nommés en PascalCase | Permet la vérification et la reprise |
| Longueur | un bloc | 4 prompts, 4 lots mobiles, liste de contrôle à chaque étape | Make dérive sur un prompt trop long |
| Fin tronquée (§29) | coupée | Section Interactivité complétée (§11 du maître) | — |

## Points à confirmer

1. **Mode sombre** : exclu. Le voulez-vous plus tard (variante Flexoki sombre) ?
2. **Marque** : l'identité est provisoire ; un nom définitif et un logo sont-ils prévus ?
3. **Textes en dur** : numéros d'urgence 117 / 118 / 112 et délais de réponse sont des valeurs de départ.
4. **Tutoiement** sur mobile, vouvoiement sur le web : confirmez ce choix.
5. **Structure Figma** : trois fichiers séparés (Mobile, Web, Back-office) ou un fichier unique à pages ? Le maître suppose un fichier unique.

## Limites

Make génère à partir de ces prompts mais je ne peux pas le piloter ; je peux lire et auditer le résultat, et créer des fichiers ou variables Figma une fois votre siège passé en **Full**.
