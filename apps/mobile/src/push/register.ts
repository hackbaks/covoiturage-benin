import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { registerDeviceToken } from '../api';

// Notification reçue application ouverte : bannière visible, sans son (l'utilisateur est déjà devant l'écran).
Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

/** Vers quel écran mener un appui sur une notification (null = rien de précis). */
export function routeForNotification(data: Record<string, unknown> | undefined): { pathname: string; params?: Record<string, string> } | null {
  const bookingId = typeof data?.bookingId === 'string' ? data.bookingId : null;
  const tripId = typeof data?.tripId === 'string' ? data.tripId : null;
  switch (data?.type) {
    case 'NEW_MESSAGE':
      return bookingId ? { pathname: '/chat/[bookingId]', params: { bookingId } } : null;
    case 'REVIEW_REQUEST':
      return bookingId ? { pathname: '/review/[bookingId]', params: { bookingId } } : null;
    case 'BOOKING_REQUESTED':
    case 'TRIP_CANCELLED':
      return tripId ? { pathname: '/driver/trip/[id]', params: { id: tripId } } : null;
    case 'BOOKING_ACCEPTED':
    case 'BOOKING_REJECTED':
    case 'BOOKING_CANCELLED':
    case 'BOOKING_EXPIRED':
    case 'TRIP_REMINDER':
    case 'TRIP_STARTED':
      return bookingId ? { pathname: '/booking/[id]', params: { id: bookingId } } : null;
    case 'ALERT_TRIP_AVAILABLE':
      return tripId ? { pathname: '/trip/[id]', params: { id: tripId } } : null;
    default:
      return null;
  }
}

async function register() {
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
    if (!enabled) return;
    void register().catch(() => undefined); // jamais bloquant : sans notifications, l'application fonctionne

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const target = routeForNotification(response.notification.request.content.data as Record<string, unknown> | undefined);
      if (target) router.push(target as never);
    });
    return () => sub.remove();
  }, [enabled]);
}
