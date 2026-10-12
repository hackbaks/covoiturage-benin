Object.assign(meta, { kicker: 'DOCUMENT DE GESTION n° 11', title: 'Registre et procédure des incidents de sécurité des données', subtitle: 'Plateforme de partage de trajets — Bénin', conf: 'Document interne — à tenir à jour', header: 'Registre et procédure des incidents de sécurité des données', toc: false });
add(h1('1.', 'Objet'));
add(p('Ce document décrit ce que fait la société lorsqu’une **donnée personnelle** est perdue, divulguée, modifiée ou consultée sans droit (fuite, accès illégitime, perte, indisponibilité prolongée). Il contient la procédure, l’échelle de gravité, une **fiche d’incident** à remplir pour chaque événement et le **registre** qui les recense. Il s’applique aussi aux quasi-incidents, utiles pour s’améliorer.'));
add(h1('2.', 'Qu’est-ce qu’un incident ?'));
add(bullet('Un secret (clé d’API, mot de passe de base, jeton) divulgué ou publié par erreur.'));
add(bullet('Un accès non autorisé à la base, au stockage des pièces ou à l’interface d’administration.'));
add(bullet('Un export de données envoyé à une mauvaise personne.'));
add(bullet('La perte d’un appareil ou d’un compte d’un membre de l’équipe ayant accès aux données.'));
add(bullet('Une défaillance de la purge ou de la suppression (donnée conservée au-delà de sa durée).'));
add(bullet('Une sauvegarde perdue ou illisible au moment d’une restauration.'));
add(h1('3.', 'Échelle de gravité'));
add(table([1200, 3600, 4226], ['Niveau', 'Critère', 'Exemple'], [
  ['1 — Faible', 'Aucune donnée sensible exposée, aucune personne identifiable touchée', 'Tentative d’accès bloquée ; erreur interne corrigée avant effet'],
  ['2 — Moyen', 'Données de quelques personnes exposées, risque limité', 'Export envoyé à un collègue non habilité et supprimé aussitôt'],
  ['3 — Élevé', 'Données d’identité, de position ou pièces de conducteurs exposées, ou nombre important de personnes', 'Accès illégitime à la base ; secret publié'],
  ['4 — Critique', 'Atteinte avérée à la sécurité physique ou exposition massive', 'Fuite de positions en direct ; vol des pièces d’identité'],
]));
add(caption('Tableau', 'Niveaux de gravité. En cas de doute, retenir le niveau supérieur.'));
add(h1('4.', 'Procédure'));
add(h2('4.1', 'Pendant l’incident (premières heures)'));
add(num('**Alerter** le responsable technique et le référent protection des données dès la détection, par téléphone.'));
add(num('**Contenir** : révoquer les sessions concernées, retirer l’accès compromis, changer les secrets exposés, isoler le serveur si nécessaire. Ne rien supprimer qui serve de preuve.'));
add(num('**Noter** l’heure, ce qui a été vu, par qui, et ce qui a été fait (fiche d’incident, § 5).'));
add(num('**Évaluer** : quelles données, combien de personnes, depuis quand, quel risque pour elles ; fixer la gravité.'));
add(h2('4.2', 'Notification'));
add(bullet('**Autorité de protection (APDP)** : à notifier si l’incident présente un risque pour les personnes. Le délai et la forme exacts sont à confirmer (question 15 du dossier de consultation) ; en attendant, viser **72 heures** après la connaissance de l’incident [à vérifier].'));
add(bullet('**Personnes concernées** : à informer sans délai si le risque est élevé (gravité 3 ou 4), de façon claire : ce qui s’est passé, les données touchées, ce qu’elles peuvent faire, qui contacter.'));
add(bullet('**Assureur** : si le contrat le prévoit, dans le délai de déclaration du contrat.'));
add(h2('4.3', 'Après l’incident'));
add(num('Corriger la cause et vérifier que la correction tient.'));
add(num('Faire un **retour d’expérience sous 14 jours** : cause, ce qui a marché, ce qui a manqué, actions.'));
add(num('Clore la fiche, mettre à jour le registre, informer la direction.'));
add(h1('5.', 'Fiche d’incident (à remplir pour chaque événement)'));
add(table([3200, 5826], ['Rubrique', 'À renseigner'], [
  ['Numéro du registre', 'INC-AAAA-NN'],
  ['Date et heure de détection', ' '],
  ['Date et heure estimées de l’incident', ' '],
  ['Détecté par', ' '],
  ['Description factuelle', ' '],
  ['Données concernées (cocher)', '☐ téléphone  ☐ prénom  ☐ position  ☐ pièces d’identité  ☐ permis  ☐ messages  ☐ autre : '],
  ['Nombre de personnes concernées', ' '],
  ['Gravité (1 à 4)', ' '],
  ['Mesures de confinement prises', ' '],
  ['APDP notifiée', '☐ non requis  ☐ oui, le ____ / ____ / ______  (référence : ______)'],
  ['Personnes informées', '☐ non requis  ☐ oui, le ____ / ____ / ______  (moyen : ______)'],
  ['Assureur informé', '☐ non requis  ☐ oui, le ____ / ____ / ______'],
  ['Cause identifiée', ' '],
  ['Actions correctives et responsables', ' '],
  ['Retour d’expérience tenu le', '____ / ____ / ______'],
  ['Clos le / par', '____ / ____ / ______   par : ______'],
]));
add(caption('Tableau', 'Modèle de fiche d’incident. Un exemplaire par événement.'));
add(h1('6.', 'Registre des incidents'));
add(p('Une ligne par incident, y compris les quasi-incidents. Le registre est tenu par le référent protection des données et présenté à la direction chaque trimestre.', { keepNext: true }));
add(table([1100, 1500, 2500, 1000, 1500, 1426], ['N°', 'Date', 'Nature', 'Gravité', 'APDP (o/n)', 'Clos le'], [
  ['INC-2026-01', ' ', ' ', ' ', ' ', ' '], ['INC-2026-02', ' ', ' ', ' ', ' ', ' '], ['INC-2026-03', ' ', ' ', ' ', ' ', ' '], ['INC-2026-04', ' ', ' ', ' ', ' ', ' '], ['INC-2026-05', ' ', ' ', ' ', ' ', ' '], ['INC-2026-06', ' ', ' ', ' ', ' ', ' '],
]));
add(caption('Tableau', 'Registre synthétique.'));
add(h1('7.', 'Contacts d’urgence'));
add(table([3000, 3000, 3026], ['Rôle', 'Nom', 'Téléphone'], [['Responsable technique', '[à désigner]', ' '], ['Référent protection des données', '[à désigner]', ' '], ['Direction', '[à désigner]', ' '], ['Avocat', '[à désigner]', ' '], ['Hébergeur (support)', '[à renseigner]', ' ']]));
add(caption('Tableau', 'Personnes à joindre. Liste à vérifier chaque trimestre.'));
