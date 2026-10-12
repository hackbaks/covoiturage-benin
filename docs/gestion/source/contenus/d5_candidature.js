Object.assign(meta, { kicker: 'DOCUMENT DE GESTION n° 14', title: 'Dossier de candidature du conducteur', subtitle: 'Formulaire type et grille de contrôle — Plateforme de partage de trajets, Bénin', conf: 'Contient des données personnelles — à traiter selon la politique de conservation', header: 'Dossier de candidature du conducteur', toc: false });
add(h1('1.', 'Utilisation'));
add(p('Ce modèle sert à **recueillir** les informations d’un candidat conducteur (partie A à D) et à **contrôler** son dossier (partie E, réservée à la vérification). Dans l’application, le candidat saisit les mêmes informations et téléverse les pièces ; le présent formulaire sert pour les inscriptions assistées et comme grille de contrôle. **Ne jamais envoyer de pièces par messagerie privée.** Les pièces sont conservées selon la politique de conservation (document 10).'));
add(h1('A.', 'Identité et contact'));
add(table([3200, 5826], ['Rubrique', 'Réponse du candidat'], [
  ['Nom', ' '], ['Prénom(s)', ' '], ['Date de naissance', ' '], ['Téléphone (connexion à l’application)', ' '], ['Quartier ou ville (approximatif, jamais l’adresse exacte)', ' '], ['Personne à prévenir en cas d’urgence (nom, téléphone)', ' '],
]));
add(caption('Tableau', 'Identité et contact.'));
add(h1('B.', 'Permis de conduire'));
add(table([3200, 5826], ['Rubrique', 'Réponse du candidat'], [
  ['Numéro du permis', ' '], ['Catégorie', ' '], ['Date d’obtention', ' '], ['Date d’expiration', ' '], ['Suspension ou retrait au cours des 5 dernières années', '☐ non   ☐ oui (préciser) :'],
]));
add(caption('Tableau', 'Permis.'));
add(h1('C.', 'Véhicule et assurance'));
add(table([3200, 5826], ['Rubrique', 'Réponse du candidat'], [
  ['Plaque d’immatriculation', ' '], ['Marque et modèle', ' '], ['Couleur', ' '], ['Année', ' '], ['Nombre de places pour passagers (hors conducteur)', ' '], ['Compagnie d’assurance', ' '], ['Numéro de police', ' '], ['Date d’expiration de l’assurance', ' '], ['L’assurance couvre-t-elle des passagers transportés à titre non professionnel ?', '☐ oui   ☐ non   ☐ je ne sais pas (contacter mon assureur)'],
]));
add(caption('Tableau', 'Véhicule et assurance.'));
add(h1('D.', 'Pièces à fournir et déclarations'));
add(h2('D.1', 'Pièces'));
add(table([4600, 2000, 2426], ['Pièce', 'Type dans l’application', 'Fournie'], [
  ['Pièce d’identité en cours de validité', 'ID_CARD', '☐'],
  ['Permis de conduire (recto verso)', 'DRIVING_LICENSE', '☐'],
  ['Carte grise du véhicule', 'VEHICLE_REGISTRATION', '☐'],
  ['Attestation d’assurance en cours de validité', 'INSURANCE', '☐'],
  ['Autre justificatif demandé', 'OTHER', '☐'],
]));
add(caption('Tableau', 'Pièces. Chaque pièce porte sa date d’expiration ; une alerte est émise avant l’échéance.'));
add(h2('D.2', 'Déclarations sur l’honneur'));
add(p('Je déclare que :', { keepNext: true }));
add(bullet('les informations et pièces fournies sont exactes et à jour ;'));
add(bullet('je ne publierai que des trajets que j’aurais effectués de toute façon, et non des courses proposées pour en tirer un revenu ;'));
add(bullet('la participation que je demande ne dépassera pas le plafond affiché et ne me procurera aucun bénéfice ;'));
add(bullet('mon véhicule est en règle (carte grise, contrôle technique, assurance) et son assurance couvre les passagers [à confirmer avec l’assureur] ;'));
add(bullet('je respecte le code de la route, ne conduis pas sous l’emprise d’alcool, de drogue ou de fatigue et respecte le nombre de places ;'));
add(bullet('j’ai lu et j’accepte la **charte du conducteur** et les **conditions d’utilisation**, et j’ai pris connaissance de la **politique de confidentialité** ;'));
add(bullet('j’accepte que mes pièces soient contrôlées par l’équipe, et que mon compte soit suspendu si une pièce expire ou en cas de manquement grave.'));
add(table([3000, 3000, 3026], ['Lieu et date', 'Nom', 'Signature'], [[' ', ' ', ' ']]));
add(caption('Tableau', 'Signature du candidat.'));
add(h1('E.', 'Cadre réservé à la vérification'));
add(table([5200, 1300, 1300, 1226], ['Point de contrôle', 'Conforme', 'Non conforme', 'Sans objet'], [
  ['Pièce d’identité lisible, en cours de validité, photo ressemblante', '☐', '☐', '☐'],
  ['Nom identique sur l’identité, le permis et la carte grise (ou lien justifié)', '☐', '☐', '☐'],
  ['Permis valide, catégorie adaptée, ancienneté suffisante [seuil à fixer après avis juridique]', '☐', '☐', '☐'],
  ['Carte grise correspondant à la plaque saisie', '☐', '☐', '☐'],
  ['Assurance valide, couvrant des passagers à titre non professionnel', '☐', '☐', '☐'],
  ['Nombre de places cohérent avec le véhicule', '☐', '☐', '☐'],
  ['Dates d’expiration saisies pour chaque pièce', '☐', '☐', '☐'],
  ['Déclarations signées et charte acceptée', '☐', '☐', '☐'],
  ['Aucun signalement ou suspension antérieur sur la plateforme', '☐', '☐', '☐'],
]));
add(caption('Tableau', 'Grille de contrôle.'));
add(table([3000, 6026], ['Décision', 'Motif et remarques'], [['☐ Validé   ☐ À compléter   ☐ Refusé', ' ']]));
add(table([3000, 3000, 3026], ['Vérificateur', 'Date', 'Délai de traitement (cible : 48 h)'], [[' ', ' ', ' ']]));
add(caption('Tableau', 'Décision. Un refus ou une demande de complément est toujours motivé et notifié au candidat.'));
