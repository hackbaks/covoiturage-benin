# Application mobile (React Native / Expo)

Expo SDK 57, React Native 0.86, Expo Router, TanStack Query, axios, zustand, expo-secure-store, socket.io-client.
Projet autonome (hors workspace pnpm) pour éviter les conflits de résolution de Metro ; il utilise npm (`.npmrc` : `legacy-peer-deps`).

```bash
cd apps/mobile
npm install
npx expo start          # Expo Go, émulateur Android ou simulateur iOS
npm run typecheck && npm test
```

## Configuration
| Variable | Rôle |
|---|---|
| `EXPO_PUBLIC_API_URL` | URL de l'API (défaut `http://localhost:3000/api/v1`). Émulateur Android : `http://10.0.2.2:3000/api/v1`. Appareil réel : l'IP du poste. |

## Tester sur Android avec Expo (sans construire d'APK)

Metro compile l'application à la volée ; aucun APK n'est nécessaire à ce stade.

1. Lancer l'API et la base (voir le README racine), puis le jeu de démonstration (section suivante).
2. `cp .env.example .env` et choisir **une** valeur de `EXPO_PUBLIC_API_URL` :
   - émulateur Android Studio : `http://10.0.2.2:3000/api/v1` (défaut du fichier) ;
   - téléphone en Wi-Fi : `http://<IP-du-poste>:3000/api/v1`, même réseau, port 3000 ouvert dans le pare-feu ;
   - téléphone en USB : `npm run android:reverse` puis `http://localhost:3000/api/v1`.
3. `npx expo start -c` (le `-c` vide le cache de Metro après tout changement de `.env`), puis `a` pour l'émulateur, ou scanner le QR code avec **Expo Go**.

Limites connues en Expo Go : les notifications push sont désactivées (retirées d'Expo Go depuis le SDK 53). Elles se testent avec une version de développement (`npx expo run:android`) ou EAS Build. Le trafic `http://` n'est accepté qu'en développement : `src/config.ts` refuse toute adresse non `https://` dans une version de production.

## Essayer avec des données de démonstration
```bash
pnpm --filter @covoiturage/api seed:demo   # conducteur +22901000001, passager +22901000002, admin +22901000003, trajet Cotonou → Porto-Novo
```
En développement (`SMS_PROVIDER=console`), le code OTP s'affiche dans les journaux de l'API. Le script est refusé en production.

## Écrans
Connexion par OTP, profil, recherche et résultats, détail du trajet, réservation, mes réservations, chat (temps réel avec repli par requêtes), évaluations,
parcours conducteur (candidature, véhicule, publication, suivi du trajet), signalement, SOS, personnes bloquées.

## Points de conception
- Jetons dans `expo-secure-store` (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) ; rafraîchissement unique en cas de requêtes concurrentes ; une panne réseau au démarrage ne déconnecte pas.
- Notifications push via le service Expo (`PUSH_PROVIDER=expo` côté API) ; les liens profonds viennent du champ `data` (`routeForNotification`).
- SOS : la position est facultative. Sans GPS l'alerte part quand même ; l'équipe est invitée à appeler la personne. L'application ne promet aucune intervention.
- Heure du Bénin (UTC+1) calculée explicitement, numéros normalisés au format béninois.

## Limites connues
Pas de carte intégrée (lieux en texte avec autocomplétion), pas de suivi de position en arrière-plan, accusés de réception push Expo non relevés.

## Builds
EAS Build (`eas build`) ; voir l'étape 8 du plan pour la publication.
