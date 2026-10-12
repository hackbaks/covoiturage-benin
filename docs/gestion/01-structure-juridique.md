# 1. Structure juridique et création

## Forme recommandée : SARL (droit OHADA)
La SARL est la forme la plus courante au Bénin. Le capital minimum légal de 1 000 000 FCFA a été supprimé en 2014 : le capital est fixé librement par les associés dans les statuts **[À VÉRIFIER auprès de l'APIEx]**. Elle limite la responsabilité des associés à leurs apports, ce qui compte ici car l'activité touche à la sécurité de personnes.

| Option | Avantage | Limite |
|---|---|---|
| SARL pluripersonnelle (2 associés ou plus) | Gouvernance partagée, entrée d'investisseurs possible | Pacte d'associés nécessaire |
| SARL unipersonnelle (SARLU) | Simplicité | Pas de partage de la charge ni des compétences |
| SAS | Souplesse des statuts, adaptée aux levées de fonds | Vérifier la disponibilité de la forme et son coût au Bénin **[À VÉRIFIER]** |

Recommandation : SARL pluripersonnelle si plusieurs fondateurs, avec capital cohérent avec le budget de démarrage (doc 6) pour éviter une société sous-capitalisée.

## Formalités (à confirmer sur monentreprise.bj / APIEx)
D'après les informations publiques consultées (guichet unique de l'APIEx, réformes de 2014 ; **à revérifier, elles datent**) :
1. Choisir la dénomination et vérifier sa disponibilité.
2. Rédiger les statuts (modèle fourni par le guichet, ou avocat/notaire).
3. Déposer le capital en banque contre récépissé.
4. Finaliser au Guichet Unique de Formalisation des Entreprises : immatriculation (RCCM), numéro fiscal (IFU) généré dans la foulée.
5. Après création : déclarations aux impôts (DGI), affiliation sociale (CNSS) si salariés, compte bancaire professionnel, publication légale si requise.

Impôt sur les sociétés : taux général de 30 % cité dans les sources consultées **[À VÉRIFIER avec un expert-comptable ; voir aussi les dispositifs pour jeunes entreprises]**.

## Activité à déclarer dans l'objet social
Rédiger l'objet social de façon **neutre et exacte** : « édition d'une plateforme numérique de mise en relation entre particuliers pour le partage de trajets ». Éviter « transport de personnes », qui pourrait entraîner des obligations d'autorisation (voir doc 2).

## Pacte d'associés (points à couvrir)
- Répartition du capital et des pouvoirs, décisions à majorité renforcée (levée de fonds, changement de modèle, paiement).
- Vesting des parts des fondateurs (acquisition progressive), clauses de départ.
- Cession exclusive à la société de **toute la propriété intellectuelle** créée pour le projet.
- Confidentialité, non-concurrence raisonnable, règles de rémunération.

## Propriété intellectuelle
| Sujet | Action |
|---|---|
| Code source | Dépôt GitHub au nom de la société (organisation, pas un compte personnel). Contrats de développement : clause de cession des droits au profit de la société (le devis le recommande déjà) |
| Marque et nom de domaine | Vérifier la disponibilité, déposer la marque auprès de l'OAPI (organisation régionale, couvre le Bénin) **[À VÉRIFIER : procédure et coût]**, acheter les noms de domaine au nom de la société |
| Comptes de publication (Google Play, Apple) | Créer au nom de la société, jamais d'un prestataire |
| Licences open source | Le projet utilise des bibliothèques sous licences permissives ; faire un inventaire (`pnpm licenses list`) avant la publication |

## Documents à produire
- Statuts, pacte d'associés, procès-verbal de nomination du gérant.
- Contrats de travail ou de prestation avec cession de propriété intellectuelle.
- Registre des décisions et tenue de comptabilité (OHADA : SYSCOHADA).

## Sources consultées
[Guide APIEx](https://monentreprise.bj/APIEX_Guide_pratique_v2_3e1993847e.pdf), [Hawksford, formes de sociétés au Bénin](https://www.hawksford.com/global-business-set-up/comparison-of-the-types-of-companies-in-benin), [Guide ADPME 2026](https://epmetest.adpme.bj/wp-content/uploads/2026/07/ADPME-Benin_Guide-complet-formalisation-2026.pdf). Aucune n'a été lue en entier ; la vérification auprès du guichet reste indispensable.
