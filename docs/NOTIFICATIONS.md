# Notifications

## Canaux

| Canal | État |
|---|---|
| In-app (centre de notifications) | Fait. Une ligne `IN_APP` est créée pour chaque événement (immédiatement, ou à l'envoi pour les lignes créées hors du service). Historique de 30 jours, purge quotidienne des lignes `IN_APP` plus anciennes. |
| Push | Fait (Expo ou FCM selon `PUSH_PROVIDER`). |
| SMS | Fait, en secours des événements critiques ; `SMS_PROVIDER=http` pour un agrégateur. |
| E-mail | **Interface seulement.** `EmailProvider` + `ConsoleEmailProvider` qui journalise (adresse masquée) sans rien envoyer. Variables : `EMAIL_PROVIDER=console`, `EMAIL_FROM`. **Prestataire à choisir** (Sendgrid, Mailgun, Resend…) puis à brancher dans `NotificationsModule` ; tant qu'il manque, ne pas présenter le canal e-mail comme actif. |

## Préférences (`GET/PUT /notifications/preferences`)

- Canaux push, SMS, e-mail ; adresse e-mail facultative (obligatoire pour activer l'e-mail).
- Types désactivés (`mutedTypes`) parmi les types connus. Les événements critiques ne sont jamais désactivables : paiement, remboursement, trajet imminent, urgence, annulation par le conducteur, aucune alternative de remplacement.
- Plage silencieuse en heure du Bénin (UTC+1) : push et SMS non critiques retenus jusqu'à la fin de la plage ; le centre de notifications et les événements critiques ne sont pas retenus.

## Administration

- `POST /notifications/send` (SUPPORT, SUPER_ADMIN) : message ciblé vers un ou plusieurs utilisateurs (100 au plus), canal facultatif (SMS ou e-mail), journalisé.
- `GET /admin/notifications/stats` : envoyées, échouées et en file, par canal et par type.
