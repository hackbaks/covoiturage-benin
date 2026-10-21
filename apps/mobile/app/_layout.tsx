import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { isRetryable } from '../src/api';
import { needsOnboarding, useAuth } from '../src/auth/store';
import { usePushRegistration } from '../src/push/register';
import { useDesignFonts } from '../src/ui/fonts';
import { Body, Button, H1, Loading } from '../src/ui/kit';
import { useFontSet, useTheme } from '../src/ui/theme';

function makeClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        // Nouvelle tentative seulement pour une panne (réseau, 5xx) : une erreur 404/409 ne se règle pas en réessayant.
        retry: (count, error) => count < 2 && isRetryable(error),
      },
      mutations: { retry: false },
    },
  });
}

export default function RootLayout() {
  const [queryClient] = useState(makeClient);
  const theme = useTheme();
  useDesignFonts(); // Geist et JetBrains Mono ; l'écran ne les attend pas (repli sur la police système)
  const fontSet = useFontSet();
  const { status, user, error, bootstrap } = useAuth();

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  // Le client de requêtes ne doit jamais conserver les données d'une personne après sa déconnexion.
  useEffect(() => {
    if (status === 'signedOut') queryClient.clear();
  }, [status, queryClient]);

  usePushRegistration(status === 'signedIn' && !needsOnboarding(user));

  if (status === 'loading') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: theme.bg }}>
        <Loading label="Ouverture…" />
      </View>
    );
  }

  if (status === 'error') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: theme.bg }}>
        <H1>Pas de connexion</H1>
        <Body>{error}</Body>
        <Button title="Réessayer" onPress={() => void bootstrap()} />
      </View>
    );
  }

  const signedIn = status === 'signedIn';
  const onboarding = signedIn && needsOnboarding(user);
  const ready = signedIn && !onboarding;
  const header = {
    // Fond de la page ; l'ombre native de l'en-tête (très légère) remplace le filet d'avant.
    headerStyle: { backgroundColor: theme.bg },
    headerTintColor: theme.text,
    headerShadowVisible: true,
    headerBackTitle: 'Retour',
    headerTitleStyle: { fontFamily: fontSet.heading, fontSize: 18 },
  };

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={theme.dark ? 'light' : 'dark'} />
        <Stack screenOptions={header}>
          <Stack.Protected guard={!signedIn}>
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
          </Stack.Protected>
          <Stack.Protected guard={signedIn}>
            <Stack.Screen name="legal/[document]" options={{ title: 'Texte juridique' }} />
          </Stack.Protected>
          <Stack.Protected guard={onboarding}>
            <Stack.Screen name="onboarding" options={{ title: 'Bienvenue', headerBackVisible: false }} />
          </Stack.Protected>
          <Stack.Protected guard={ready}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="search" options={{ title: 'Chercher un trajet' }} />
            <Stack.Screen name="results" options={{ title: 'Trajets proposés' }} />
            <Stack.Screen name="trip/[id]" options={{ title: 'Trajet' }} />
            <Stack.Screen name="reserver/[tripId]" options={{ title: 'Réservation', headerBackVisible: false }} />
            <Stack.Screen name="booking/[id]" options={{ title: 'Ma réservation' }} />
            <Stack.Screen name="chat/[bookingId]" options={{ title: 'Messages' }} />
            <Stack.Screen name="review/[bookingId]" options={{ title: 'Évaluer le trajet', presentation: 'modal' }} />
            <Stack.Screen name="driver/apply" options={{ title: 'Devenir conducteur' }} />
            <Stack.Screen name="driver/dossier" options={{ title: 'Mon dossier' }} />
            <Stack.Screen name="driver/pieces" options={{ title: 'Mes pièces' }} />
            <Stack.Screen name="driver/piece-new" options={{ title: 'Déposer une pièce' }} />
            <Stack.Screen name="driver/piece/[id]" options={{ title: 'Pièce' }} />
            <Stack.Screen name="driver/vehicle-new" options={{ title: 'Ajouter un véhicule' }} />
            <Stack.Screen name="driver/trip-new" options={{ title: 'Proposer un trajet' }} />
            <Stack.Screen name="driver/trip/[id]" options={{ title: 'Mon trajet' }} />
            <Stack.Screen name="sos" options={{ title: 'Urgence', presentation: 'modal' }} />
            <Stack.Screen name="report" options={{ title: 'Signaler', presentation: 'modal' }} />
            <Stack.Screen name="edit-profile" options={{ title: 'Mon profil' }} />
            <Stack.Screen name="country" options={{ title: 'Mon pays' }} />
            <Stack.Screen name="blocked" options={{ title: 'Personnes bloquées' }} />
            <Stack.Screen name="payment/[bookingId]" options={{ title: 'Paiement', headerBackVisible: false, gestureEnabled: false }} />
            <Stack.Screen name="receipt/[paymentId]" options={{ title: 'Reçu' }} />
            <Stack.Screen name="cancel/[bookingId]" options={{ title: 'Annulation' }} />
            <Stack.Screen name="replacement/[bookingId]" options={{ title: 'Trajet de remplacement' }} />
            <Stack.Screen name="transactions" options={{ title: 'Transactions' }} />
            <Stack.Screen name="payouts" options={{ title: 'Reversements' }} />
            <Stack.Screen name="ratings/[userId]" options={{ title: 'Évaluations' }} />
            <Stack.Screen name="identity" options={{ title: 'Identité' }} />
            <Stack.Screen name="notifications/index" options={{ title: 'Notifications' }} />
            <Stack.Screen name="notifications/preferences" options={{ title: 'Préférences' }} />
            <Stack.Screen name="incident/index" options={{ title: 'Signalements' }} />
            <Stack.Screen name="incident/new" options={{ title: 'Signaler un incident' }} />
            <Stack.Screen name="incident/[id]" options={{ title: 'Suivi du signalement' }} />
            <Stack.Screen name="driver/trips" options={{ title: 'Mes trajets' }} />
            <Stack.Screen name="driver/trip-edit/[id]" options={{ title: 'Modifier le trajet' }} />
            <Stack.Screen name="driver/cancel/[id]" options={{ title: 'Annuler le trajet' }} />
            <Stack.Screen name="driver/vehicles" options={{ title: 'Mes véhicules' }} />
            <Stack.Screen name="driver/vehicle/[id]" options={{ title: 'Véhicule' }} />
            <Stack.Screen name="driver/suspendu" options={{ title: 'Compte suspendu' }} />
            <Stack.Screen name="driver/trips-annules" options={{ title: 'Trajets annulés' }} />
          </Stack.Protected>
        </Stack>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
