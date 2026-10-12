Object.assign(meta, { kicker: 'DOCUMENT DE GESTION n° 13', title: 'Plan de continuité d’activité et de reprise', subtitle: 'Plateforme de partage de trajets — Bénin', conf: 'Document interne — à tester avant le pilote', header: 'Plan de continuité d’activité et de reprise', toc: false });
add(h1('1.', 'Objet'));
add(p('Ce plan décrit comment la société **maintient ou rétablit le service** après une panne ou un sinistre, et **ce que voient les utilisateurs** pendant ce temps. Il porte sur le serveur, la base de données, les services tiers (SMS, cartographie, notifications, stockage) et les personnes. Les objectifs sont des cibles de planification, à confirmer par des essais en préproduction.'));
add(h1('2.', 'Objectifs de reprise'));
add(table([3400, 2000, 3626], ['Objectif', 'Cible', 'Justification'], [
  ['Perte de données maximale acceptable (RPO)', '24 heures', 'Sauvegarde quotidienne de la base'],
  ['Délai de remise en service (RTO) — panne du serveur', '4 heures', 'Rebuild du serveur à partir des images et de la dernière sauvegarde'],
  ['Délai de remise en service (RTO) — base corrompue', '6 heures', 'Restauration puis rejeu des suppressions'],
  ['Information des utilisateurs', '1 heure après constat', 'Message sur les canaux de support'],
]));
add(caption('Tableau', 'Objectifs. Un RPO de 24 h signifie que jusqu’à une journée de réservations et de messages pourrait être perdue ; à rapprocher du nombre d’utilisateurs du pilote.'));
add(h1('3.', 'Ce qui est en place'));
add(bullet('Sauvegarde quotidienne chiffrée de la base (script de sauvegarde), conservée 14 jours en local, **à copier hors du serveur**.'));
add(bullet('Procédure de restauration dans une base vide (script de restauration).'));
add(bullet('Sondes de santé : vivacité et disponibilité (la seconde renvoie une erreur si la base est injoignable).'));
add(bullet('Redémarrage automatique des conteneurs et arrêt propre lors des mises à jour ; retour arrière par l’étiquette de version précédente.'));
add(bullet('Notifications envoyées par une file avec reprises : un fournisseur momentanément indisponible ne perd pas les messages.'));
add(h1('4.', 'Scénarios et réponses'));
add(table([1700, 2200, 3400, 1726], ['Scénario', 'Effet pour l’utilisateur', 'Réponse', 'Responsable'], [
  ['Serveur indisponible', 'Application inaccessible', 'Vérifier l’hébergeur ; redémarrer ; sinon recréer le serveur à partir des images et de la dernière sauvegarde', 'Technique'],
  ['Base de données corrompue ou perdue', 'Erreurs partout', 'Arrêter l’API ; restaurer la dernière sauvegarde ; rejouer les suppressions ; redémarrer ; vérifier', 'Technique'],
  ['Perte de l’hébergeur', 'Service arrêté', 'Récupérer la sauvegarde hors site ; déployer chez un second hébergeur (compose identique) ; changer le DNS', 'Technique et direction'],
  ['Agrégateur SMS en panne', 'Impossible de se connecter ou de recevoir un code', 'Basculer sur un second agrégateur (à contracter avant le pilote) ; informer les utilisateurs', 'Technique'],
  ['Service de cartographie en panne', 'Recherche d’adresses et itinéraires dégradés', 'Message d’information ; vérifier le quota et la clé ; comportement exact à tester en préproduction', 'Technique'],
  ['Notifications push en panne', 'Pas de rappels', 'Les SMS critiques restent possibles ; information sur les canaux de support', 'Technique'],
  ['Secret compromis', 'Aucun effet visible, risque de fuite', 'Révoquer et renouveler le secret ; ouvrir une fiche d’incident (document 11)', 'Technique et référent données'],
  ['Compte d’administrateur compromis', 'Accès illégitime aux données', 'Suspendre le compte ; révoquer les sessions ; vérifier le journal d’audit ; fiche d’incident', 'Technique'],
  ['Indisponibilité d’une personne clé', 'Retards de traitement', 'Binôme pour chaque rôle ; accès partagés documentés ; astreinte à deux (document 12)', 'Direction'],
  ['Perte de connectivité du bureau', 'Équipe sans accès', 'Travail par téléphone mobile en partage de connexion', 'Exploitation'],
]));
add(caption('Tableau', 'Scénarios de panne et réponses.'));
add(h1('5.', 'Communication'));
add(num('Constat de la panne (heure, étendue) par le technique, signalé à la direction.'));
add(num('Message court aux utilisateurs dans l’heure : ce qui ne marche pas, ce qui marche, quand le prochain point aura lieu.'));
add(num('Point toutes les deux heures tant que le service n’est pas rétabli.'));
add(num('Message de fin et, si des données ont été perdues, explication claire (jusqu’à 24 h).'));
add(p('En cas de panne liée à la sécurité des données, suivre aussi la procédure du document 11.'));
add(h1('6.', 'Essais et entretien'));
add(table([4200, 2400, 2426], ['Essai', 'Fréquence', 'Responsable'], [
  ['Restauration d’une sauvegarde sur une autre machine', 'Avant le pilote, puis chaque mois', 'Technique'],
  ['Mesure du délai réel de remise en service (exercice complet)', 'Avant le pilote, puis chaque semestre', 'Technique'],
  ['Test de bascule SMS vers le second agrégateur', 'Avant le pilote, puis chaque semestre', 'Technique'],
  ['Revue du plan et des contacts', 'Chaque trimestre', 'Direction'],
]));
add(caption('Tableau', 'Calendrier des essais. Une sauvegarde jamais restaurée n’est pas une sauvegarde.'));
add(h1('7.', 'Limites connues'));
add(bullet('Le serveur unique est un **point de défaillance unique** : pas de haute disponibilité pendant le pilote ; le RTO repose sur la reconstruction.'));
add(bullet('Les images de conteneur et le compose de production **n’ont pas encore été exécutés** : les délais ci-dessus sont des hypothèses à mesurer.'));
add(bullet('Le comportement de l’application en cas de panne de la cartographie n’est pas encore vérifié.'));
