import type { Metadata } from 'next';
import { NotificationPreferencesScreen } from '@/components/notifications/NotificationPreferences';

export const metadata: Metadata = { title: 'Préférences de notification', robots: { index: false } };

export default function NotificationPreferencesPage() {
  return <NotificationPreferencesScreen />;
}
