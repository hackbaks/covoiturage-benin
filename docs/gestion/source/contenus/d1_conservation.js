Object.assign(meta, { kicker: 'DOCUMENT DE GESTION n° 10', title: 'Politique de conservation et de suppression des données', subtitle: 'Plateforme de partage de trajets — Bénin', conf: 'Document interne — à valider par l’avocat et à signer avant le pilote', header: 'Politique de conservation et de suppression des données', toc: false });
add(h1('1.', 'Objet et portée'));
add(p('Cette politique fixe **combien de temps** la société conserve chaque catégorie de données personnelles traitées par la plateforme, **comment** elles sont supprimées et **qui** en répond. Elle s’applique à l’application mobile, à l’interface d’administration, au serveur et aux sauvegardes. Elle complète le registre des traitements (document 3 du dossier de gestion).'));
add(h1('2.', 'Principes'));
add(bullet('**Minimisation** : on ne conserve que ce qui sert une finalité précise.'));
add(bullet('**Durée limitée** : toute donnée a une durée de conservation ; passé ce délai, elle est supprimée ou rendue anonyme.'));
add(bullet('**Suppression effective** : une suppression retire aussi les fichiers (pièces des conducteurs) et les copies actives ; les sauvegardes expirent à leur tour (§ 5).'));
add(bullet('**Gel exceptionnel** : une donnée peut être conservée plus longtemps seulement en cas de litige, d’enquête, de sinistre ou d’obligation légale, sur décision écrite (§ 6).'));
add(h1('3.', 'Durées de conservation'));
add(table([1900, 2300, 2000, 2826], ['Catégorie', 'Durée', 'Déclencheur', 'Mécanisme'], [
  ['Codes de connexion (OTP)', '24 h', 'Expiration du code', 'Purge automatique quotidienne'],
  ['Sessions de connexion', '30 jours', 'Expiration ou révocation', 'Purge automatique quotidienne'],
  ['Position en direct', '24 h', 'Dernière mise à jour', 'Purge automatique quotidienne'],
  ['Liens de partage de trajet', '7 jours', 'Expiration ou révocation', 'Purge automatique quotidienne'],
  ['Recherches', '90 jours', 'Création', 'Purge automatique quotidienne'],
  ['Notifications envoyées', '90 jours', 'Création', 'Purge automatique quotidienne'],
  ['Messages', '12 mois', 'Création', 'Purge automatique quotidienne'],
  ['Alertes d’urgence traitées', '12 mois', 'Traitement', 'Purge automatique quotidienne'],
  ['Signalements clos', '24 mois', 'Décision', 'Purge automatique quotidienne'],
  ['Journal d’audit', '24 mois', 'Création', 'Purge automatique quotidienne'],
  ['Pièces refusées', '90 jours', 'Refus', 'Purge automatique (fichier puis ligne)'],
  ['Acceptations des textes juridiques', 'Durée du compte, puis forme anonyme', 'Fermeture du compte', 'Conservées avec le compte anonymisé : preuve de consentement, sans donnée d’identité'],
  ['Pièces des conducteurs', 'Durée de la qualité de conducteur', 'Fermeture du compte', 'Suppression à la fermeture ; contrôle manuel'],
  ['Compte et profil', 'Durée du compte', 'Suppression demandée', 'Bouton « Supprimer mon compte »'],
  ['Trajets et réservations', '5 ans, forme réduite [à vérifier]', 'Fin du trajet', 'À mettre en place après avis de l’avocat'],
]));
add(caption('Tableau', 'Durées proposées. Les durées marquées « à vérifier » dépendent de l’avis juridique.'));
add(h1('4.', 'Procédures'));
add(h2('4.1', 'Suppression à la demande de la personne'));
add(num('La personne utilise « Supprimer mon compte » dans l’application, ou écrit au référent protection des données.'));
add(num('Le système supprime les jetons, les pièces et leurs fichiers, et anonymise le profil ; l’historique nécessaire aux autres participants est conservé sous une identité anonyme.'));
add(num('Le référent confirme par écrit sous 30 jours et inscrit la demande dans le registre (document 11).'));
add(h2('4.2', 'Purge périodique'));
add(p('Une tâche automatique s’exécute chaque nuit (04 h 15, heure du Bénin) et consigne dans les journaux le nombre de lignes supprimées par catégorie. **Le référent contrôle chaque mois** que les nombres sont cohérents et que la tâche s’est bien exécutée ; un échec répété est traité comme un incident (document 11).'));
add(h1('5.', 'Sauvegardes'));
add(p('Les sauvegardes chiffrées sont conservées 14 jours en local ; les copies hors du serveur suivent la même durée, sauf décision contraire écrite. Une donnée supprimée peut donc subsister dans une sauvegarde jusqu’à 14 jours. En cas de restauration, **les suppressions et purges intervenues depuis la sauvegarde sont rejouées** avant la remise en service.'));
add(h1('6.', 'Gel des données'));
add(p('Une donnée peut être conservée au-delà de sa durée si elle est nécessaire à un litige, à une enquête, à un sinistre ou à une obligation légale. Le gel est décidé par écrit par la direction, après avis de l’avocat, avec le périmètre, le motif et la date de fin. Le gel est inscrit dans le registre ; la purge automatique ne s’y applique qu’après sa levée.'));
add(note('Mise en œuvre actuelle : la purge automatique ne distingue pas encore les données gelées. Tant que cette fonction n’existe pas, **suspendre la tâche** (variable JOBS_ENABLED) ou exporter les données concernées avant la purge.'));
add(h1('7.', 'Responsabilités'));
add(table([2600, 6426], ['Rôle', 'Responsabilité'], [
  ['Direction', 'Approuve la politique, décide des gels, alloue les moyens'],
  ['Référent protection des données', 'Contrôle mensuel de la purge, traite les demandes des personnes, tient le registre, informe la direction'],
  ['Responsable technique', 'Maintient la purge et les sauvegardes, rejoue les suppressions après restauration, corrige les échecs'],
  ['Exploitation', 'Signale toute demande de suppression ou d’accès reçue par le support'],
]));
add(caption('Tableau', 'Répartition des responsabilités.'));
add(h1('8.', 'Révision'));
add(p('La politique est revue **une fois par an** et à chaque changement de fournisseur, de finalité ou de texte légal. Chaque révision est consignée ci-dessous.'));
add(table([1800, 2400, 2400, 2426], ['Version', 'Date', 'Changement', 'Approuvé par'], [['1.0', '12 octobre 2026', 'Première version', ''], ['', '', '', ''], ['', '', '', '']]));
add(caption('Tableau', 'Historique des versions.'));
add(h1('9.', 'Approbation'));
add(table([3000, 3000, 3026], ['Fonction', 'Nom et signature', 'Date'], [['Direction', '', ''], ['Référent protection des données', '', ''], ['Avocat (visa)', '', '']]));
add(caption('Tableau', 'Signatures.'));
