# Application mobile (React Native / Expo)

TypeScript, Expo Router, TanStack Query, axios, expo-secure-store.
Projet autonome (hors workspace pnpm) pour éviter les conflits de résolution de Metro ; il utilise npm.

```bash
cd apps/mobile
npm install
npx expo start          # Expo Go ou émulateur
npm run typecheck && npm test
```

Variable : `EXPO_PUBLIC_API_URL` (par défaut `http://localhost:3000/api/v1`; sur émulateur Android utiliser `http://10.0.2.2:3000/api/v1`).
Builds de production : EAS Build (`eas build`).
