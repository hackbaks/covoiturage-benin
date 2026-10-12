# 6. Budget et finances

Sources des chiffres : cahiers de devis du dossier `docs/` (montants indicatifs en FCFA, version du 22 septembre 2026). Tout chiffre marqué **(hyp.)** est une **hypothèse de ma part**, non sourcée, à remplacer par des devis réels. Taux utilisé : 1 USD ≈ 600 FCFA (hyp.).

## 1. Investissement de départ
| Poste | Montant (FCFA) | Source |
|---|---|---|
| Développement du MVP (8 lots du devis) | 8 200 000 | Devis. **Valeur de référence si externalisé** ; le code existe déjà dans ce dépôt, le coût réel dépend de ce qui reste à faire (tests sur appareils, design, recette) |
| Intégration des API tierces hors paiement | 300 000 – 675 000 | Devis API |
| Création de la société et conseil juridique (qualification, CGU, APDP) | 800 000 – 2 000 000 | (hyp.) |
| Étude assurance et prime initiale | À chiffrer par les assureurs | — |
| Comptes de publication (Google Play ≈ 25 USD une fois, Apple ≈ 99 USD par an) | ≈ 75 000 | (hyp. à vérifier) |
| Nom de domaine, certificats | 20 000 – 40 000 | (hyp.) |
| Lancement du pilote (supports, rencontres, partenariats) | 500 000 – 1 000 000 | (hyp.) |
| Réserve pour imprévus (10 %) | ≈ 1 000 000 | (hyp.) |
| **Total (développement externalisé)** | **≈ 10,9 – 13 M** | |
| **Total (développement déjà réalisé en interne)** | **≈ 2,7 – 4,8 M** | |

Options du devis, **hors périmètre de départ** : paiement intégré 0,6 – 1 M ; vérification documentaire avancée 0,8 – 1,5 M ; version web utilisateur 0,8 – 1,4 M ; analytics avancé 0,3 – 0,6 M.

## 2. Coûts mensuels récurrents (pilote de 200 utilisateurs)
| Poste | Mensuel (FCFA) | Source |
|---|---|---|
| API cartographie, SMS, stockage, e-mail, suivi d'erreurs (pilotage retenu) | ≈ 100 000 (fourchette 50 000 – 150 000) | Devis API |
| Hébergement serveur (VPS, sauvegardes hors site) | 40 000 – 80 000 | (hyp.) |
| Support & maintenance | 200 000 – 500 000 | Devis |
| Assurance (RC et complémentaire) | À chiffrer | — |
| Comptabilité, frais bancaires | 50 000 – 100 000 | (hyp.) |
| Animation communauté / support utilisateur (temps partiel) | 100 000 – 200 000 | (hyp.) |
| **Total mensuel hors assurance** | **≈ 490 000 – 1 030 000** | |

**Point d'attention : les SMS.** Le tarif public Twilio consulté vaut 0,2985 USD par SMS vers le Bénin, soit ≈ 180 FCFA. Les 400 SMS/mois du devis coûtent ≈ 72 000 FCFA : conforme. Mais **à 2 000 utilisateurs ≈ 720 000 FCFA/mois**, les SMS deviennent le premier poste variable. Comparer un agrégateur local ou régional et limiter l'envoi aux événements critiques (la connexion par code reste nécessaire).

## 3. Trésorerie sur 12 mois (scénario pilote, sans revenu, développement déjà réalisé)
Hypothèse : mois 1 à 3 de préparation (juridique, assurance, APDP) avec coûts fixes réduits (≈ 0,3 M par mois), pilote complet de mois 4 à 12 (9 mois).

| | Bas de fourchette | Haut de fourchette |
|---|---|---|
| Démarrage (société, juridique, comptes, domaine, pilote, imprévus) | 2,7 M | 4,8 M |
| Mois 1-3 : 3 × 0,3 M | 0,9 M | 0,9 M |
| Mois 4-12 : 9 × (0,5 M bas, 1,0 M haut) | 4,5 M | 9,0 M |
| **Total sur 12 mois** | **8,1 M** | **14,7 M** |

**Besoin de financement indicatif pour tenir 12 mois sans revenu : 8 à 15 M FCFA**, hors assurance. Si le développement est externalisé, ajouter 8,2 M. À consolider avec les devis réels.

## 4. Modèle économique (options, toutes soumises à l'avis du doc 2)
| Option | Principe | Avantage | Risque |
|---|---|---|---|
| A. Gratuit pendant le pilote | Aucun revenu, mesurer l'usage | Pas de risque de requalification en transport rémunéré | Coûts à financer |
| B. Frais de service sur la participation | Part fixe ou pourcentage prélevé sur chaque réservation | Revenu proportionnel à l'usage | Peut fragiliser la qualification de partage de frais ; impose le paiement intégré et des obligations de paiement |
| C. Abonnement conducteur ou passager | Forfait mensuel | Revenu prévisible | Peut être lu comme une rémunération de transport |
| D. Offres entreprises / universités | Forfait pour les trajets des salariés ou étudiants | Revenu B2B indépendant de la participation | Cycle de vente long |
| E. Partenariats (stations, assureurs, annonceurs locaux) | Visibilité contre financement | Pas de lien avec le trajet | Revenu faible au début |

Recommandation : **A pendant le pilote, puis D en priorité**, B seulement après avis juridique et choix d'un prestataire de paiement.

### Seuil de rentabilité (illustration, hyp.)
Participation moyenne : 1 500 FCFA par place pour ≈ 35 km. Frais de service de 10 % → 150 FCFA par réservation. Pour couvrir 700 000 FCFA de charges mensuelles :
`700 000 ÷ 150 ≈ 4 700 réservations par mois`, soit ≈ 155 par jour. C'est un ordre de grandeur : il montre qu'**un modèle fondé uniquement sur de petits frais de service exige un volume élevé** et pousse vers les options D et E.

## 5. Règles de gestion financière
- Compte bancaire professionnel dédié dès la création ; aucun frais payé depuis un compte personnel.
- Tous les comptes fournisseurs au nom de la société (doc 8) ; alertes de budget sur les API (Google, SMS).
- Budget mensuel suivi dans un tableau unique : prévu, réel, écart, par poste.
- Paiements aux prestataires **par jalons** (20 / 15 / 25 / 25 / 15 % selon le devis), jamais 100 % avant livraison.
- Comptabilité en SYSCOHADA ; déclarations fiscales via un expert-comptable **[À VÉRIFIER : régime d'imposition et TVA applicables]**.

## 6. Paiement par Mobile Money (phase 2)
Prérequis avant toute activation : avis juridique (doc 2) ; choix d'un prestataire agréé (les opérateurs de monnaie électronique sont régulés par la BCEAO **[À VÉRIFIER]**) ; contrat précisant frais par transaction, délais de reversement, remboursements, rétrofacturations ; traitement comptable des fonds en transit ; politique de remboursement dans les CGU. Le produit ne contient pas de module de paiement.

## 7. Financement possible (pistes à explorer, non vérifiées)
Apport des fondateurs ; prêts d'honneur et programmes d'incubation/accélération ; subventions locales pour l'entrepreneuriat numérique ; partenaires publics ou universitaires pour le pilote ; fonds d'amorçage régionaux. Aucun dispositif n'a été vérifié ici.
