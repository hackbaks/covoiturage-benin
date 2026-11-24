# 8. Fournisseurs et contrats

Principe du devis : **tous les comptes sont ouverts au nom de la société**, jamais d'un prestataire ni d'une personne ; au moins deux administrateurs par compte.

## Comptes à ouvrir
| Service | Usage | Variables de l'API | Notes |
|---|---|---|---|
| Hébergeur (VPS, Europe ou Afrique) | Serveur unique du compose de production | — | Sauvegardes chiffrées hors site ; vérifier la localisation des données (doc 3) |
| Registraire de domaine | `API_DOMAIN`, `ADMIN_DOMAIN` | — | Verrouillage du domaine, double authentification |
| Stockage objet compatible S3 | Documents des conducteurs | `S3_*` | Bucket privé, chiffrement, versionnage, accès restreint |
| SMS (Twilio, ou agrégateur local) | Codes de connexion | `SMS_PROVIDER=twilio` (`TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_MESSAGING_SERVICE_SID` ou `TWILIO_FROM`) ou `SMS_PROVIDER=http`, `SMS_API_URL`, `SMS_API_KEY`, `SMS_SENDER` | Voir les critères ci-dessous ; l'adaptateur `http-sms.provider.ts` suppose un envoi JSON `{to, from, text}` avec jeton Bearer |
| Google Maps Platform | Adresses, itinéraires | `MAPS_PROVIDER=google`, `GOOGLE_MAPS_API_KEY` | Restreindre la clé au serveur ; quotas et budgets avec alertes |
| Expo (EAS) | Builds mobiles, notifications | `PUSH_PROVIDER=expo`, `EXPO_ACCESS_TOKEN` | Compte d'organisation |
| Google Play Console / Apple Developer | Publication | — | Au nom de la société (numéro D-U-N-S pour Apple selon les cas **[À VÉRIFIER]**) |
| Messagerie transactionnelle (facultatif) | E-mails de support | — | Non utilisé par le code actuel |
| Suivi d'erreurs | Alertes | — | Non intégré au code ; à choisir puis brancher |
| Banque | Compte professionnel | — | — |

## Choix de l'agrégateur SMS (critères pondérés)
| Critère | Poids |
|---|---|
| Délivrabilité réelle vers MTN et Moov Bénin (essai de 50 SMS) | 30 % |
| Prix par SMS et frais fixes | 20 % |
| Identifiant d'expéditeur personnalisé accepté | 10 % |
| API documentée, stabilité, rapports de livraison | 15 % |
| Conformité aux règles des opérateurs et à la protection des données | 15 % |
| Support et réactivité | 10 % |

## Contrats à signer
| Contrat | Clauses à vérifier |
|---|---|
| Prestataire de développement (si recours externe) | Cession de propriété intellectuelle, dépôt Git au nom de la société, accès aux environnements, garantie de correction 30 à 90 jours, paiement par jalons, confidentialité |
| Hébergeur / S3 / SMS / cartographie | Niveaux de service, localisation des données, sous-traitance, protection des données, durée et résiliation, plafonds de responsabilité |
| Contrats de travail et de collaboration | Cession de propriété intellectuelle, confidentialité des données personnelles |
| Partenaires (employeurs, universités) | Rôles, absence d'exclusivité, données échangées |

## Grille de comparaison de prestataires (reprise du devis)
Compréhension du produit 15 % · mobile 15 % · backend 15 % · UX/UI 10 % · sécurité et données 10 % · QA et tests 10 % · références 10 % · prix et transparence 10 % · maintenance 5 %.

## Calendrier d'ouverture des comptes (délais indicatifs)
Création de société → banque → domaine et hébergeur → agrégateur SMS (essai) → cartographie et stockage → stores (les revues des stores peuvent prendre plusieurs jours à semaines). Prévoir ces délais dans le chemin critique.

## Note : Twilio (SMS)
Le connecteur Twilio est écrit et testé avec des réponses simulées ; **il n'a jamais envoyé un vrai SMS**. Points à faire valider avant le lancement : (1) la couverture du Bénin (+229) et les prix chez Twilio ; (2) l'expéditeur utilisable au Bénin (identifiant alphanumérique enregistré, ou numéro) ; (3) l'essai de délivrabilité vers MTN et Moov (critère 30 % de la grille ci-dessus) ; (4) le **transfert de données hors du Bénin** (Twilio est un prestataire étranger : le numéro de téléphone et le texte du SMS lui sont transmis), à déclarer ou faire autoriser auprès de l'APDP et à citer dans la politique de confidentialité ; (5) le contrat et le traitement des données de Twilio. Les SMS contenant un code de connexion ne sont jamais écrits dans nos journaux.
