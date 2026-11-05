import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { registerDeviceToken } from '../api';
import { routeForNotification } from '../lib/notificationRoute';

// Expo Go (Android) ne gère plus les notifications push depuis le SDK 53 : on les désactive là, sans erreur.
// Elles fonctionnent dans une version de développement ou de production (`expo run:android`, EAS Build).
const IN_EXPO_GO = String(Constants?.executionEnvironment) === 'storeClient';

// Notification reçue application ouverte : bannière visible, sans son (l'utilisateur est déjà devant l'écran).
if (!IN_EXPO_GO) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

export { routeForNotification };

async function register() {
  if (IN_EXPO_GO) return;
  if (!Device.isDevice) return; // les simulateurs ne reçoivent pas de notifications
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
  if (status !== 'granted') return; // refus respecté : l'application reste utilisable (SMS de secours côté serveur)

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', { name: 'Notifications', importance: Notifications.AndroidImportance.HIGH });
  }
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  const { data: token } = await Notifications.getExpoPushTokenAsync(projectId ? { projectId } : undefined);
  await registerDeviceToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
}

/** Enregistre l'appareil pour les notifications (une fois connecté) et gère l'appui sur une notification. */
export function usePushRegistration(enabled: boolean) {
  useEffect(() => {
    if (!enabled || IN_EXPO_GO) return;
    void register().catch(() => undefined); // jamais bloquant : sans notifications, l'application fonctionne

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const target = routeForNotification(response.notification.request.content.data as Record<string, unknown> | undefined);
      if (target) router.push(target as never);
    });
    return () => sub.remove();
  }, [enabled]);
}
