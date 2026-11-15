# Notifications

## Canaux

| Canal | État |
|---|---|
| In-app (centre de notifications) | Fait. Une ligne `IN_APP` est créée pour chaque événement (immédiatement, ou à l'envoi pour les lignes créées hors du service). Historique de 30 jours, purge quotidienne des lignes `IN_APP` plus anciennes. |
| Push | Fait (Expo ou FCM selon `PUSH_PROVIDER`). |
| SMS | Fait, en secours des événements critiques ; `SMS_PROVIDER=http` pour un agrégateur. |
| E-mail | `EmailProvider` avec deux implémentations : `ConsoleEmailProvider` (journalise, rien n'est expédié) et `ResendEmailProvider` ([Resend](https://resend.com)). Variables : `EMAIL_PROVIDER=resend`, `RESEND_API_KEY`, `EMAIL_FROM` (domaine **vérifié chez Resend**). Un échec d'envoi lève une erreur et la livraison est réessayée. Contrat relu dans la documentation Resend (`User-Agent` obligatoire, `Idempotency-Key` utilisée pour qu'un réessai ne duplique pas l'e-mail, 429 au-delà de 10 requêtes/s). **Aucun envoi réel n'a été fait** : en faire un en préproduction avant de présenter le canal comme actif. L'e-mail reste désactivé par défaut pour chaque utilisateur (`allowEmail`). |

## Préférences (`GET/PUT /notifications/preferences`)

- Canaux push, SMS, e-mail ; adresse e-mail facultative (obligatoire pour activer l'e-mail).
- Types désactivés (`mutedTypes`) parmi les types connus. Les événements critiques ne sont jamais désactivables : paiement, remboursement, trajet imminent, urgence, annulation par le conducteur, aucune alternative de remplacement.
- Plage silencieuse en heure du Bénin (UTC+1) : push et SMS non critiques retenus jusqu'à la fin de la plage ; le centre de notifications et les événements critiques ne sont pas retenus.

## Administration

- `POST /notifications/send` (SUPPORT, SUPER_ADMIN) : message ciblé vers un ou plusieurs utilisateurs (100 au plus), canal facultatif (SMS ou e-mail), journalisé.
- `GET /admin/notifications/stats` : envoyées, échouées et en file, par canal et par type.
